import { memo, useEffect, useRef, useState } from 'react';

const MessageRow = memo(function MessageRow({ nickname, text, points }) {
  return (
    <p>
      <strong>{nickname}</strong> <span>{text}</span>
      {points && <b className="party-correct">猜中 · +{points}</b>}
    </p>
  );
});

export const Messages = memo(function Messages({ entries, placeholder }) {
  const list = useRef(null);
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight;
  }, [entries.at(-1)?.id]);
  return (
    <div className="party-messages" ref={list} role="log" aria-label={placeholder}>
      {!entries.length && <p className="party-muted">{placeholder}</p>}
      {entries.map(({ id, nickname, text, points }) => (
        <MessageRow key={id} nickname={nickname} text={text} points={points} />
      ))}
    </div>
  );
});

export function ChatForm({ placeholder, onSubmit, disabled }) {
  const [text, setText] = useState('');
  return (
    <form className="party-form" onSubmit={(event) => {
      event.preventDefault();
      const guess = text.trim();
      if (guess) onSubmit(guess, () => setText((current) => current === text ? '' : current));
    }}>
      <input aria-label={placeholder} placeholder={placeholder} maxLength={300} value={text}
        disabled={disabled} onChange={(event) => setText(event.target.value)} />
      <button type="submit" disabled={disabled || !text.trim()}>发送</button>
    </form>
  );
}
