import welcomeBg from '../assets/welcome-bg.png';

export default function WelcomeScreen({ onEnter }) {
  return (
    <div className="welcome-screen">
      <img src={welcomeBg} alt="" className="welcome-bg" />
      <div className="welcome-overlay" />
      <div className="welcome-content">
        <h1 className="welcome-title">Limiting Belief Destroyer</h1>
        <p className="welcome-subtitle">Identify, reframe, and destroy what holds you back.</p>
        <button className="btn btn-primary welcome-cta" onClick={onEnter}>
          Get Started
        </button>
      </div>
    </div>
  );
}
