export function FolderArt() {
  return (
    <div className="folder-art" aria-hidden="true">
      <div className="folder-shadow" />
      <div className="folder-back" />
      <div className="folder-tab" />
      <div className="paper paper-back">
        <i />
        <i />
        <i />
      </div>
      <div className="paper paper-front">
        <b />
        <i />
        <i />
        <i />
      </div>
      <div className="folder-cover">
        <span className="folder-label">
          <i />
          <i />
        </span>
      </div>
      <div className="art-spark spark-one">✦</div>
      <div className="art-spark spark-two">✧</div>
    </div>
  );
}
