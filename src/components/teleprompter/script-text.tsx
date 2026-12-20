const CUE = /^\[[^\]\n]{1,48}\]$/;

export function ScriptText({ body }: { body: string }) {
  return body.split("\n").map((line, index) => {
    const trimmed = line.trim();
    if (CUE.test(trimmed)) {
      return (
        <span key={index} className="prompter-cue">
          {trimmed.slice(1, -1)}
        </span>
      );
    }
    if (!trimmed) return <span key={index} className="prompter-blank" />;
    return (
      <span key={index} className="prompter-line">
        {line}
      </span>
    );
  });
}
