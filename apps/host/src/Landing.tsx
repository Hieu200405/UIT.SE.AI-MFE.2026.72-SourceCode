import React, { useState } from 'react';

const scenes = [
  { name: 'Làng sớm', description: 'Chào hỏi · Có chặng chơi thử' },
  { name: 'Chợ quê', description: 'Hỏi giá · Chọn số lượng · Thanh toán' },
  { name: 'Bến sông', description: 'Hỏi đường · Hỏi giờ chuyến · Mua vé' },
];

const steps = [
  { name: 'Gặp nhân vật', detail: 'Đọc tình huống để biết mình đang nói với ai.' },
  { name: 'Thử nói một câu', detail: 'Chọn lời đáp. Nếu chưa đúng, bạn có gợi ý để thử lại.' },
  { name: 'Lưu kỷ niệm', detail: 'Qua chặng, lưu tem vào bộ sưu tập của bạn.' },
];

export function Landing({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [scene, setScene] = useState(0);
  return (
    <main lang="vi" aria-labelledby="cutit-heading">
      <section className="host:cutit-hero">
        <div className="host:cutit-copy">
          <p className="host:cutit-kicker"><span aria-hidden="true">✦</span> MỘT CHUYẾN ĐI BẰNG TIẾNG VIỆT</p>
          <h1 id="cutit-heading">Đi một vòng,<br /><em>học một câu.</em></h1>
          <p className="host:cutit-intro">Tập nói tiếng Việt trong những tình huống đời thường. Mỗi lần chơi, bạn mang về một câu dùng được ngoài đời.</p>
          <div className="host:cutit-hero-actions">
            <a className="host:cutit-primary" href="/welcome" onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate('/welcome');
            }}>Bắt đầu học <span aria-hidden="true">→</span></a>
            <a className="host:cutit-sample" href="/learn/sample" onClick={event => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate('/learn/sample');
            }}>Thử một chặng <span aria-hidden="true">↗</span></a>
          </div>
          <p className="host:cutit-footnote">Không cần đăng nhập · 2 câu chơi thử</p>
        </div>
        <div>
          <figure className="host:cutit-postcard" aria-label="Bưu thiếp ba điểm dừng">
            <div className="host:cutit-scene" data-scene={scene} aria-hidden="true">
              <div className="host:cutit-mascot" key={scene} />
              <span className="host:cutit-scene-index">0{scene + 1} / 03</span>
              <span className="host:cutit-twinkle">✦</span>
            </div>
            <figcaption aria-live="polite">
              <b>{scenes[scene].name}</b>
              <small>{scenes[scene].description}</small>
            </figcaption>
            <span className="host:cutit-postmark" aria-hidden="true" />
          </figure>
          <div className="host:cutit-scene-tabs" role="group" aria-label="Chọn bưu thiếp">
            {scenes.map(({ name }, index) => (
              <button type="button" key={name} aria-pressed={scene === index} onClick={() => setScene(index)}>
                <span aria-hidden="true">0{index + 1}</span> {name}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="host:cutit-section" aria-labelledby="cutit-how">
        <p className="host:cutit-kicker">NHỊP CHƠI</p>
        <h2 id="cutit-how">Từ gặp gỡ đến sưu tầm</h2>
        <ol className="host:cutit-steps">
          {steps.map(({ name, detail }, index) => (
            <li key={name}>
              <span className="host:cutit-step-icon" aria-hidden="true"><b>0{index + 1}</b></span>
              <h3>{name}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="host:cutit-section host:cutit-faq" aria-labelledby="cutit-faq">
        <div>
          <p className="host:cutit-kicker">TRƯỚC KHI BẮT ĐẦU</p>
          <h2 id="cutit-faq">Bạn có thắc mắc?</h2>
        </div>
        <div>
          <details>
            <summary>Mình chưa biết tiếng Việt, học được không?</summary>
            <p>Có. Bạn có thể luyện từ lời chào và xem bản dịch trong hội thoại.</p>
          </details>
          <details>
            <summary>Cần bật mic để luyện không?</summary>
            <p>Không. Bạn có thể nhập câu trả lời bằng bàn phím.</p>
          </details>
        </div>
      </section>
      <footer className="host:cutit-section host:cutit-footer"><b>Cu Tít</b></footer>
    </main>
  );
}
