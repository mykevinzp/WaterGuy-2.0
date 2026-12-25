import Image from "next/image";

// Loading splash: the intro's second screen (logo and "Feel the ease"), with no controls.
export default function Splash() {
  return (
    <div className="wg-intro wg-splash" role="status" aria-label="Loading Water Guy">
      <section className="wg-intro-slide">
        <div className="wg-words-stack">
          <div className="wg-intro-logo-card">
            <Image src="/logo.png" width={768} height={512} alt="" />
          </div>
          <h2 className="wg-intro-head wg-caps">
            <span className="wg-word">Feel the</span>
            <span className="wg-word">ease</span>
          </h2>
        </div>
      </section>
    </div>
  );
}
