import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getQuizQuestions, submitQuiz } from "./api";
import { t, useLanguage } from "./i18n";

function MiniStars({ rating }) {
  const stars = rating > 0 ? "*".repeat(Math.round(rating)) : "New";
  return <span style={{ color: "#C8A45D" }} className="text-xs">{stars}</span>;
}

function ChatWidget() {
  const lang = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [result, setResult] = useState(null);
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef(null);
  const startedRef = useRef(false);

  useEffect(() => {
    getQuizQuestions().then(setQuestions);
  }, []);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, typing]);

  function pushBotMessage(text, delay) {
    setTyping(true);
    setTimeout(function () {
      setTyping(false);
      setMessages(function (prev) {
        return prev.concat([{ sender: "bot", text: text }]);
      });
    }, delay || 700);
  }

 function openChat() {
    setIsOpen(true);
  }

  useEffect(() => {
    if (isOpen && !startedRef.current && questions.length > 0) {
      startedRef.current = true;
      setMessages([{ sender: "bot", text: t("cw_greeting", lang) }]);
      pushBotMessage(questions[0].text, 900);
    }
  }, [isOpen, questions]);

  function selectOption(option) {
    setMessages(function (prev) {
      return prev.concat([{ sender: "user", text: option.text }]);
    });
    const updatedAnswers = answers.concat([option.id]);
    setAnswers(updatedAnswers);

    const nextStep = step + 1;
    if (nextStep < questions.length) {
      setStep(nextStep);
      pushBotMessage(questions[nextStep].text, 900);
    } else {
      setTyping(true);
      submitQuiz(updatedAnswers).then(function (data) {
        setTyping(false);
        setResult(data);
        setMessages(function (prev) {
          return prev.concat([
            { sender: "bot", text: t("cw_recommend_prefix", lang) + " " + data.recommended_category + ". " + t("cw_recommend_suffix", lang) },
          ]);
        });
      });
    }
  }

  function restart() {
    startedRef.current = false;
    setStep(0);
    setAnswers([]);
    setMessages([]);
    setResult(null);
    openChat();
  }

  const currentQuestion = questions[step];

  return (
   <div className="fixed bottom-72 right-6 z-50">
      {isOpen ? (
        <div className="w-80 sm:w-96 bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden" style={{ height: "480px" }}>
          <div className="bg-gradient-to-r from-navy to-navy-surface px-4 py-3 flex justify-between items-center">
            <p className="text-warm-white text-sm font-semibold">{t("cw_assistant_title", lang)}</p>
            <button onClick={() => setIsOpen(false)} className="text-warm-white text-lg leading-none">
              &times;
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {messages.map(function (message, index) {
              if (message.sender === "bot") {
                return (
                  <div key={index} className="bg-gray-100 text-navy text-sm rounded-2xl rounded-bl-sm px-3 py-2 max-w-[85%]">
                    {message.text}
                  </div>
                );
              }
              return (
                <div key={index} className="bg-swiss-red text-white text-sm rounded-2xl rounded-br-sm px-3 py-2 max-w-[85%] ml-auto">
                  {message.text}
                </div>
              );
            })}

            {typing ? (
              <div className="bg-gray-100 text-slate text-sm rounded-2xl rounded-bl-sm px-3 py-2 w-14">
                <span>...</span>
              </div>
            ) : null}

            {result ? (
              <div className="space-y-2 pt-1">
                {result.matching_agencies.length === 0 ? (
                  <p className="text-slate text-xs">{t("cw_no_agencies", lang)}</p>
                ) : null}
                {result.matching_agencies.map(function (agency) {
                  return (
                    <Link
                      key={agency.id}
                      to={"/agencies/" + agency.id}
                      onClick={() => setIsOpen(false)}
                      className="block bg-white border border-gray-200 rounded-xl p-3 hover:border-swiss-red transition"
                    >
                      <p className="text-sm font-semibold text-navy">{agency.name}</p>
                      <p className="text-xs text-slate">{agency.city}, {agency.canton}</p>
                      <MiniStars rating={agency.average_rating} />
                    </Link>
                  );
                })}
                <button onClick={restart} className="text-xs text-slate underline pt-1">
                  {t("cw_start_over", lang)}
                </button>
              </div>
            ) : null}

            <div ref={bottomRef}></div>
          </div>

          {!result && !typing && currentQuestion ? (
            <div className="border-t border-gray-100 px-4 py-3 space-y-2 max-h-40 overflow-y-auto">
              {currentQuestion.options.map(function (option) {
                return (
                  <button
                    key={option.id}
                    onClick={() => selectOption(option)}
                    className="block w-full text-left text-sm bg-gray-50 hover:bg-gray-100 rounded-lg px-3 py-2 transition"
                  >
                    {option.text}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : (
       <button onClick={openChat} className="relative w-16 h-16 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-swiss-red opacity-40 animate-ping"></span>
          <span className="relative bg-swiss-red hover:bg-swiss-red-hover text-white rounded-full w-14 h-14 shadow-xl flex items-center justify-center transition [transform-style:preserve-3d] hover:[transform:perspective(600px)_rotateY(8deg)_scale(1.05)]">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="5" y="8" width="14" height="11" rx="3" stroke="white" strokeWidth="1.6"/>
              <path d="M12 8V5" stroke="white" strokeWidth="1.6" strokeLinecap="round"/>
              <circle cx="12" cy="3.5" r="1.3" fill="white"/>
              <circle cx="9.2" cy="13" r="1.3" fill="white"/>
              <circle cx="14.8" cy="13" r="1.3" fill="white"/>
              <path d="M9 16.5C9.8 17.2 10.9 17.5 12 17.5C13.1 17.5 14.2 17.2 15 16.5" stroke="white" strokeWidth="1.4" strokeLinecap="round"/>
              <path d="M2.5 12.5V15" stroke="white" strokeWidth="1.6" strokeLinecap="round"/>
              <path d="M21.5 12.5V15" stroke="white" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
            <span className="absolute -top-1 -right-1 bg-gold text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none">AI</span>
          </span>
        </button>
      )}
    </div>
  );
}

export default ChatWidget;