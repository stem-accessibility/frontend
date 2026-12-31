import React from "react";
import { Link } from "react-router-dom";
import { EXAMPLE_REPRESENTATIONS_PATH } from "../lib/exampleLinks";
import "../pages/styles/HomeLanding.css";

const FLOWCHART_REPS_URL = EXAMPLE_REPRESENTATIONS_PATH;

const HowItWorks: React.FC = () => (
  <section className="home-section" aria-labelledby="how-title">
    <div className="home-section__inner">
      <header className="home-section__header">
        <h2 id="how-title" className="home-section__title">
          How It Works
        </h2>

        <p className="home-section__lead">
          A figure or slide deck, which is converted into descriptive text, and when
          possible, structured data (which you can edit). The result is a permalink to an image and other accessible representations that students can pick among based on their preferences and needs — and download, annotate, or copy to edit for homework.
        </p>
      </header>

      {/* Stepper */}
      <ol className="how-steps" aria-label="STEM-Accessibility workflow">
        {/* Step 1 */}
        <li className="how-step">
          <div className="how-step__meta">
            <div className="how-step__kicker">Step 1</div>
            <h3 className="how-step__title">Upload your original figure or slide deck</h3>
            <p className="how-step__desc">
              We extract the data and generate accessible formats.
            </p>
          </div>

          <figure className="how-step__card">
            <div className="how-step__frame">
              <img
                src="/original.jpg"
                alt="Original flowchart image before accessibility processing."
                loading="lazy"
              />
            </div>
            <figcaption className="how-step__caption">Original figure (image input)</figcaption>
          </figure>
        </li>

        <div className="how-connector" aria-hidden="true">
          <span className="how-connector__line" />
          <span className="how-connector__arrow">→</span>
        </div>

        {/* Step 2 */}
        <li className="how-step">
          <div className="how-step__meta">
            <div className="how-step__kicker">Step 2</div>
            <h3 className="how-step__title">Check the descriptive text and verify in the visual editor (if available for this data type)</h3>
            
          </div>

          <figure className="how-step__card">
            <div className="how-step__frame">
              <img
                src="/editor.png"
                alt="STEM-Accessibility visual editor showing a flowchart with editable nodes and connections."
                loading="lazy"
              />
            </div>
            <figcaption className="how-step__caption">Human-in-the-loop verification</figcaption>
          </figure>
        </li>

        <div className="how-connector" aria-hidden="true">
          <span className="how-connector__line" />
          <span className="how-connector__arrow">→</span>
        </div>

        {/* Step 3 */}
        <li className="how-step">
          <div className="how-step__meta">
            <div className="how-step__kicker">Step 3</div>
            <h3 className="how-step__title">Publish a permalink</h3>
            <p className="how-step__desc">
             You can choose to make it available publicly, only to people with the link, or keep it private. Students can explore the diagram in their preferred format, attach private study notes, download editable source or Word/LaTeX turn-in files, or make a copy to edit and compare with the original.
            </p>

            <Link
              className="how-step__link"
              to={FLOWCHART_REPS_URL}
            >
              View examples.
            </Link>
          </div>

          
        </li>
      </ol>
    </div>
  </section>
);

export default HowItWorks;
