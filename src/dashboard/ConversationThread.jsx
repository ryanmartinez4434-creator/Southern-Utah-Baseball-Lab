import React from 'react';
import { Send } from 'lucide-react';

export function ConversationThread({
  messages,
  currentUserId,
  senderName,
  value,
  onChange,
  onSubmit,
  sending,
  disabled,
  emptyTitle,
  emptyCopy,
}) {
  return (
    <section className="conversation-thread" aria-label="Conversation">
      {messages.length === 0
        ? <div className="conversation-empty"><strong>{emptyTitle}</strong><p>{emptyCopy}</p></div>
        : <div className="conversation-history" role="log" aria-live="polite" aria-relevant="additions">
          {messages.map((message) => {
            const ownMessage = message.sender_id === currentUserId;
            return (
              <article className={`conversation-message${ownMessage ? ' own' : ''}`} key={message.id}>
                <div className="conversation-message-meta">
                  <strong>{senderName(message)}</strong>
                  <time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time>
                </div>
                <p>{message.message}</p>
              </article>
            );
          })}
        </div>}
      <form className="conversation-compose" onSubmit={onSubmit}>
        <label className="conversation-compose-label" htmlFor="conversation-message">Message</label>
        <textarea
          id="conversation-message"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows="3"
          maxLength="4000"
          placeholder="Write a message…"
          required
          disabled={disabled || sending}
        />
        <div className="conversation-compose-actions">
          <span>{value.length}/4000</span>
          <button className="primary-action" type="submit" disabled={disabled || sending || !value.trim()}>
            <Send size={16} /> {sending ? 'Sending…' : 'Send message'}
          </button>
        </div>
      </form>
    </section>
  );
}