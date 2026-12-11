import { memo, useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import { EMOJIS } from '../data/emojis';

const emojisByName = new Map(EMOJIS.map((emoji) => [emoji.name, emoji]));

const MessageRow = memo(function MessageRow({ nickname, text, points, emojiName }) {
  const emoji = emojisByName.get(emojiName);
  return (
    <p>
      <strong>{nickname}</strong> {text && <span>{text}</span>}
      {emoji && <img className="party-chat-emoji" src={emoji.url} alt={emoji.name} loading="lazy" />}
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
      {entries.map(({ id, nickname, text, points, emojiName }) => (
        <MessageRow key={id} nickname={nickname} text={text} points={points} emojiName={emojiName} />
      ))}
    </div>
  );
});

export function ChatForm({ placeholder, onSubmit, onEmoji, disabled }) {
  const [text, setText] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [search, setSearch] = useState('');
  const filteredEmojis = EMOJIS.filter(({ name }) => name.includes(search.trim()));

  return (
    <div className="party-composer">
      {onEmoji && showEmojis && !disabled && (
        <div className="party-emoji-picker">
          <input aria-label="搜索表情包" placeholder="搜索表情包" value={search}
            onChange={(event) => setSearch(event.target.value)} />
          <div className="party-emoji-grid">
            {filteredEmojis.map(({ name, url }) => (
              <button key={name} type="button" title={name} onClick={() => {
                onEmoji(name);
                setShowEmojis(false);
                setSearch('');
              }}>
                <img src={url} alt="" loading="lazy" />
                <span>{name}</span>
              </button>
            ))}
            {!filteredEmojis.length && <p>没有匹配的表情包</p>}
          </div>
        </div>
      )}
      <form className="party-form" onSubmit={(event) => {
        event.preventDefault();
        const guess = text.trim();
        if (guess) onSubmit(guess, () => setText((current) => current === text ? '' : current));
      }}>
        {onEmoji && <button type="button" disabled={disabled} aria-label="表情包" title="表情包"
          aria-expanded={!disabled && showEmojis} onClick={() => setShowEmojis(!showEmojis)}>
          <Smile size={18} aria-hidden="true" />
        </button>}
        <input aria-label={placeholder} placeholder={placeholder} maxLength={300} value={text}
          disabled={disabled} onChange={(event) => setText(event.target.value)} />
        <button type="submit" disabled={disabled || !text.trim()}>发送</button>
      </form>
    </div>
  );
}

export function PublicChatForm({ mode, send, ...props }) {
  return <ChatForm {...props} onEmoji={(emojiName) => send('party_emoji_chat', { mode, emojiName })} />;
}
