"""One-time backfill / repair script.

Three real jobs it does, all safe to re-run:

1. Migrates every case study from the old single-evidence-file format
   (evidence_url / evidence_thumbnail_url / evidence_extracted_text as
   flat fields) into the new evidence: [...] list format.

2. Generates missing thumbnails/extracted text for anything uploaded
   BEFORE those features existed.

3. Repairs evidence that's already in the new list format but is still
   missing its thumbnail or extracted text - e.g. a PDF uploaded during
   an earlier version of this feature where generation failed silently,
   or genuinely never ran. Having an `evidence` array does NOT mean every
   item in it is fully processed - this checks each item individually
   rather than treating "has an array" as "already correct," which is
   what let a broken entry slip through backfill runs before this one.

Run once from the project root:
    python backfill_case_study_evidence.py
"""
import os

from database import SessionLocal
import models
from routers.agencies import CASE_STUDY_EVIDENCE_DIR, _generate_pdf_thumbnail, _extract_pdf_text
from vision_service import describe_case_study_evidence_image


def _process_one_evidence_file(url: str) -> dict:
    """Given an existing evidence_url, generates whatever's missing
    (thumbnail for a PDF, a description for an image) and returns a full
    EvidenceFile-shaped dict. Best-effort - a file that can't be read
    (moved, deleted, corrupted) still gets a valid entry with empty
    extras, rather than being dropped or crashing the whole backfill."""
    is_pdf = url.lower().endswith(".pdf")
    local_path = url.lstrip("/")
    thumbnail_url = None
    extracted_text = ""

    if os.path.exists(local_path):
        with open(local_path, "rb") as f:
            content = f.read()
        if is_pdf:
            filename = os.path.basename(local_path)
            thumbnail_url = _generate_pdf_thumbnail(content, CASE_STUDY_EVIDENCE_DIR, filename)
            extracted_text = _extract_pdf_text(content)
        else:
            # This is the slow step - a real AI vision model call, can
            # take up to a few minutes depending on hardware. Printing
            # this before the call, not after, is what actually matters -
            # otherwise a long wait here looks identical to a genuine
            # hang, which is exactly what led to this backfill run being
            # interrupted before it could save anything.
            print(f"    Analyzing image with AI (can take a minute or two)... {local_path}")
            extracted_text = describe_case_study_evidence_image(content)
    else:
        print(f"    (file not found on disk, skipping content extraction: {local_path})")

    return {
        "url": url,
        "is_pdf": is_pdf,
        "thumbnail_url": thumbnail_url,
        "extracted_text": extracted_text or None,
    }


def _repair_evidence_item(item: dict) -> tuple[dict, bool]:
    """Checks ONE evidence entry that's already in the new format - if
    it's a PDF missing its thumbnail, or missing extracted text
    entirely, regenerates from the real file on disk. Returns
    (possibly-updated item, whether anything changed)."""
    url = item.get("url")
    if not url:
        return item, False
    is_pdf = bool(item.get("is_pdf"))
    needs_repair = (is_pdf and not item.get("thumbnail_url")) or not item.get("extracted_text")
    if not needs_repair:
        return item, False

    local_path = url.lstrip("/")
    if not os.path.exists(local_path):
        print(f"    (file not found on disk, cannot repair: {local_path})")
        return item, False

    with open(local_path, "rb") as f:
        content = f.read()

    updated = dict(item)
    if is_pdf:
        if not updated.get("thumbnail_url"):
            filename = os.path.basename(local_path)
            updated["thumbnail_url"] = _generate_pdf_thumbnail(content, CASE_STUDY_EVIDENCE_DIR, filename)
        if not updated.get("extracted_text"):
            updated["extracted_text"] = _extract_pdf_text(content) or None
    else:
        if not updated.get("extracted_text"):
            print(f"    Analyzing image with AI (can take a minute or two)... {local_path}")
            updated["extracted_text"] = describe_case_study_evidence_image(content) or None

    return updated, True


def _is_real_evidence_reference(url: str) -> bool:
    """Distinguishes an actual proof file (uploaded locally, or a direct
    link to one) from a bare webpage URL that ended up in the evidence
    field by mistake - the website-crawl extraction used to fill
    evidence_url with whatever page it found a case study mentioned on,
    which isn't a proof file at all and can't be rendered as one. A local
    upload always starts with /static/; an external link is only treated
    as real evidence if it plainly points at an actual file."""
    if url.startswith("/static/"):
        return True
    return url.lower().split("?")[0].endswith((".png", ".jpg", ".jpeg", ".webp", ".pdf"))


def main():
    db = SessionLocal()
    try:
        agencies = db.query(models.Agency).filter(models.Agency.case_studies.isnot(None)).all()
        migrated_count = 0
        repaired_count = 0
        cleaned_count = 0
        for agency in agencies:
            case_studies = agency.case_studies or []
            if not case_studies:
                continue
            changed = False
            new_case_studies = []
            for cs in case_studies:
                if cs.get("evidence"):
                    # Already on the new format - but check each item for
                    # missing thumbnails/text rather than assuming the
                    # whole thing is fine just because the array exists.
                    # A bare webpage citation from the old crawl-extraction
                    # bug isn't a proof file at all - drop those outright
                    # rather than trying to "repair" something that was
                    # never real evidence to begin with.
                    new_evidence = []
                    cs_changed = False
                    for item in cs["evidence"]:
                        url = item.get("url") or ""
                        if not _is_real_evidence_reference(url):
                            print(f"  Removing invalid evidence reference (not a real file): {agency.name} - \"{cs.get('title', '(untitled)')}\" - {url}")
                            cs_changed = True
                            cleaned_count += 1
                            continue
                        repaired, item_changed = _repair_evidence_item(item)
                        if item_changed:
                            print(f"  Repairing: {agency.name} - \"{cs.get('title', '(untitled)')}\" - {item.get('url')}")
                            cs_changed = True
                        new_evidence.append(repaired)
                    if cs_changed:
                        new_cs = dict(cs)
                        new_cs["evidence"] = new_evidence
                        new_case_studies.append(new_cs)
                        changed = True
                        repaired_count += 1
                    else:
                        new_case_studies.append(cs)
                    continue
                old_url = cs.get("evidence_url")
                new_cs = dict(cs)
                if old_url and _is_real_evidence_reference(old_url):
                    print(f"  Migrating: {agency.name} - \"{cs.get('title', '(untitled)')}\"")
                    evidence_item = _process_one_evidence_file(old_url)
                    new_cs["evidence"] = [evidence_item]
                    changed = True
                    migrated_count += 1
                else:
                    if old_url:
                        print(f"  Dropping invalid evidence reference (not a real file): {agency.name} - \"{cs.get('title', '(untitled)')}\" - {old_url}")
                        changed = True
                        cleaned_count += 1
                    new_cs["evidence"] = []
                new_case_studies.append(new_cs)
            if changed:
                agency.case_studies = new_case_studies
                # Committed per-agency, not once at the very end - a slow
                # AI call partway through a long run used to mean an
                # interruption (or a crash) threw away every repair done
                # so far, even ones that had nothing to do with whatever
                # was slow. Now each agency's progress is saved as soon as
                # it's done, so stopping partway through never loses work
                # that already finished, and re-running just picks up
                # wherever it left off.
                db.commit()
                print(f"  Saved progress for {agency.name}.")
        print(f"\nDone - migrated {migrated_count} old-format case studies, repaired {repaired_count} with missing thumbnails/text, removed {cleaned_count} invalid (non-file) evidence references.")
    finally:
        db.close()


if __name__ == "__main__":
    main()