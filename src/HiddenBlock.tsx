import { useEffect, useRef, useState } from 'react';
import {
  answerLimit,
  bitkubChance,
  bitkubHeatBonus,
  bitkubOre,
  colors,
  commonChance,
  items,
  quizAttempts,
  quizLevels,
  region,
  rareChance,
  type Command,
  type Quiz,
} from '../shared';
import { Icon } from './Panels';
import './quiz.css';

type Props = {
  quiz?: Quiz;
  depth: number;
  drawn?: number;
  minedBitkub?: number;
  busy: boolean;
  error: string;
  act: (command: Command) => void;
  resume: () => void;
};

export function HiddenBlock({ quiz, depth, drawn, minedBitkub, busy, error, act, resume }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [answer, setAnswer] = useState('');
  const asking = quiz?.phase === 'answer';
  const retries = quiz && quiz.remaining < quizAttempts;
  const review = quiz?.phase === 'review';
  const legendary = minedBitkub ?? (drawn === bitkubOre ? 1 : 0);
  function continueMining() {
    if (busy) return;
    if (review) act({ action: 'dismissReview' });
    else if (drawn !== undefined || legendary) resume();
  }

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    setAnswer('');
    if (asking) input.current?.focus();
    else primary.current?.focus();
  }, [quiz?.remaining, asking, drawn, review]);

  return (
    <dialog
      className={legendary ? 'quiz legendary' : 'quiz'}
      aria-labelledby="quiz-title"
      ref={dialog}
      onKeyDown={(event) => {
        // A held mining key must not type into the newly focused text field.
        if (event.repeat && (event.key.length === 1 || event.key === 'Enter')) event.preventDefault();
      }}
      onCancel={(event) => {
        event.preventDefault();
        continueMining();
      }}
    >
      {legendary ? (
        <div className="quiz-draw">
          <h2 id="quiz-title">Legendary find!</h2>
          <div className="drawn-item">
            <Icon name={'item' + bitkubOre} size={96} />
            <strong>+{legendary} {items[bitkubOre]}</strong>
          </div>
          <p className="heat-bonus">+{legendary * bitkubHeatBonus} m of heat resistance this run</p>
          <p>Return now to keep your ore, or risk it and dig deeper.</p>
          <button className="gold" disabled={busy} onClick={() => act({ action: 'return' })}>
            Return to surface
          </button>
          <button className="continue" ref={primary} disabled={busy} onClick={continueMining}>
            Keep mining
          </button>
        </div>
      ) : review ? (
        <div className="quiz-review" role="status">
          <h2 id="quiz-title">Out of tries</h2>
          <p className="question">{quiz.prompt}</p>
          <div className="quiz-solution">
            <span>Correct answer</span>
            <strong>{quiz.solution}</strong>
          </div>
          <p>No mineral this time. Your backpack is unchanged.</p>
          <button className="gold" ref={primary} disabled={busy} onClick={continueMining}>
            Keep mining
          </button>
        </div>
      ) : asking && quiz ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim() && !busy) act({ action: 'answer', answer: answer.trim() });
          }}
        >
          <div className="quiz-heading">
            <span className="quiz-block" aria-hidden="true">
              ?
            </span>
            <div>
              <h2 id="quiz-title">Hidden block</h2>
              <div className="quiz-tries" aria-live="polite">
                {Array.from({ length: quizAttempts }, (_, i) => (
                  <i key={i} aria-hidden="true" className={i < quiz.remaining ? 'lit' : ''} />
                ))}
                {quiz.remaining} {quiz.remaining === 1 ? 'try' : 'tries'} left
              </div>
            </div>
            <button
              type="button"
              className="quiz-skip"
              aria-label="Skip question"
              title="Skip question without a mineral"
              disabled={busy}
              onClick={() => act({ action: 'skipQuiz' })}
            >
              ×
            </button>
          </div>
          <div className="quiz-level">
            {quizLevels[region(depth)]} · {depth} m
          </div>
          <p className="question">{quiz.prompt}</p>
          <input
            ref={input}
            aria-label="Your answer"
            name="answer"
            value={answer}
            maxLength={answerLimit}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            readOnly={busy}
            placeholder="Type a short answer"
            onChange={(event) => setAnswer(event.target.value)}
          />
          <p className={retries ? 'retry' : ''} role="status">
            {quiz.hint ? (
              <>
                <strong>Hint {quizAttempts - quiz.remaining}/{quizAttempts - 1}</strong> {quiz.hint}
                {quiz.extraHint && <span className="quiz-clue">{quiz.extraHint}</span>}
              </>
            ) : retries ? 'Incorrect. Try another answer.' : 'Answer correctly to draw one mineral.'}
          </p>
          <button className="gold" disabled={busy || !answer.trim()}>
            {busy ? 'Checking…' : 'Check answer'}
          </button>
        </form>
      ) : drawn === undefined ? (
        <div className="quiz-draw">
          <h2 id="quiz-title">Correct!</h2>
          <div className="mineral-line">
            {items.slice(0, 6).map((name, i) => (
              <Icon key={name} name={'item' + i} size={42} />
            ))}
          </div>
          <p>One draw earned</p>
          <p>
            {commonChance}% common · {rareChance}% rare
            <strong className="legendary-odds">{bitkubChance}% legendary · {items[bitkubOre]}</strong>
          </p>
          <button className="gold" ref={primary} disabled={busy} onClick={() => act({ action: 'draw' })}>
            {busy ? 'Drawing…' : 'Draw mineral'}
          </button>
        </div>
      ) : (
        <div className="quiz-draw">
          <h2 id="quiz-title">{drawn >= 3 ? 'Rare find!' : 'Common find'}</h2>
          <div className="drawn-item" style={{ color: colors[drawn] }}>
            <Icon name={'item' + drawn} size={88} />
            <strong>+1 {items[drawn]}</strong>
          </div>
          <p>Added to your backpack. Return to the surface to secure it.</p>
          <button className="gold" ref={primary} onClick={resume}>
            Keep mining
          </button>
        </div>
      )}
      {error && (
        <p className="retry" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
