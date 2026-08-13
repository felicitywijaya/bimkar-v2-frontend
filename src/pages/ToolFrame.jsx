import "../ToolFrame.css";

export default function ToolFrame({ title, src }) {
  return (
    <main className="dashboard tool-frame-page">
      <h1>{title}</h1>
      <iframe
        src={src}
        title={title}
        className="tool-frame"
        allow="microphone; camera"
      />
    </main>
  );
}