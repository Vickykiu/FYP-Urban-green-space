export default function WordReveal({ children, startIndex = 0 }) {
  const text = String(children ?? '');
  const tokens = text.split(/(\s+)/);
  const wordCount = tokens.filter(token => token.trim()).length;
  let wordIndex = 0;
  return <span className="word-reveal" style={{ '--word-count': Math.min(wordCount + startIndex, 33) }}>
    {tokens.map((token, index) => {
      if (!token.trim()) return token;
      const currentWord = Math.min(wordIndex++ + startIndex, 32);
      return <span className="word-reveal-word" style={{ '--word-index': currentWord,
        '--word-enter-delay': `${currentWord * 58}ms`,
        '--word-exit-delay': `${Math.max(0, Math.min(wordCount + startIndex, 33) - currentWord - 1) * 8}ms` }} key={index}>{token}</span>;
    })}
  </span>;
}
