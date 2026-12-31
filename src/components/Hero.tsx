import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { EXAMPLE_REPRESENTATIONS_PATH } from "../lib/exampleLinks";
import "../pages/styles/HomeLanding.css";


const REPS_HUB_URL = EXAMPLE_REPRESENTATIONS_PATH;


const Hero: React.FC = () => {
  const { user } = useAuth();

  return (
  <section className="hero" aria-labelledby="hero-title">
    <div className="hero__inner">
      <div className="hero__copy">
       

        <h1 id="hero-title" className="hero__title">
          Make figures accessible.
        </h1>

        <p className="hero__subtitle">
         Generate accessible representations of figures such as flowcharts, trees, lists, arrays, logic circuits, and charts.
        </p>


        <ul className="hero__bullets" aria-label="Key capabilities">
          <li>Educators: Turn existing figures into structured data with associated, accessible representations. Share one link that works across different access needs</li>
          <li>Students: Explore figures through audio, text, keyboard navigation, and touch — take private study notes, make a copy to edit and compare changes, or download editable source and Word/LaTeX documents for homework</li>
        </ul>

        <div className="hero__actions">
          <Link className="btn hero__cta" to="/upload">
            Upload a figure or slide deck
          </Link>
          {!user && (
            <Link className="btn btn--secondary hero__secondary" to="/login">
              Log in or sign up
            </Link>
          )}
          <Link className="btn btn--outline hero__secondary" to="/browse">
            Browse public figures
          </Link>
        </div>

        <p className="hero__fineprint">
          {user
            ? "Your figures and shared pages are listed on your dashboard."
            : "Free to sign up. All LLM use is optional, and disclosed."}
        </p>
      </div>

      <div className="hero__media" aria-label="Product preview">
        <div className="hero__mock">
          <div className="hero__mockTop">
            <span className="hero__dot" />
            <span className="hero__dot" />
            <span className="hero__dot" />
          </div>

          <div className="hero__mockBody">
            
             
              <Link
                className="hero__mockHeadline"
                to={REPS_HUB_URL}
              >
                One figure. Multiple accessible representations
              </Link>
            

         <div className="hero__reps" role="group" aria-label="Accessible figure representations">
  {[
    { src: "/original.jpg", label: "Figure in its original visual form", alt: "Original flowchart figure before accessibility processing" },
    { src: "/description.png", label: "Structured, sectioned explanation", alt: "Long description view presenting a structured textual explanation of a flowchart" },
    { src: "/keyboard.png", label: "Navigate figures with a keyboard", alt: "Keyboard-navigable figure interface highlighting focused nodes" },
    { src: "/tactile-real.jpeg", label: "Tactile rendering for swell paper", alt: "Tactile flowchart representation designed for braille or swell paper output" },
  ].map((rep) => (
    <figure className="hero__rep" key={rep.src}>
      <div className="hero__repFrame">
        <img src={rep.src} alt={rep.alt} loading="lazy" />
      </div>
      <figcaption>{rep.label}</figcaption>
    </figure>
  ))}
</div>


          </div>
        </div>

        
      </div>
    </div>
  </section>
  );
};

export default Hero;
