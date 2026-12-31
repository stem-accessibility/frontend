// src/pages/About.tsx
import React from "react";
import "./styles/AboutPage.css";

const ARBORETUM_URL = "https://github.com/ritesh-kanchi/Arboretum";
const ARBORETUM_PAPER_URL = "https://dl.acm.org/doi/10.1145/3772318.3791656";
const OLLI_URL = "https://github.com/umwelt-data/olli";
const OLLI_DOCS_URL = "https://umwelt-data.github.io/olli/";
const MATHJAX_URL = "https://www.mathjax.org/";
const SRE_URL = "https://github.com/Speech-Rule-Engine/speech-rule-engine";
const ERIE_URL = "https://github.com/see-mike-out/erie-web";
const ERIE_DOCS_URL = "https://see-mike-out.github.io/erie-documentation";
const ERIE_PAPER_URL = "https://doi.org/10.1145/3613904.3642442";
const UNICHART_URL = "https://github.com/vis-nlp/UniChart";
const UNICHART_PAPER_URL = "https://aclanthology.org/2023.emnlp-main.906";
const MERMAID_URL = "https://mermaid.js.org/";
const REACT_FLOW_URL = "https://reactflow.dev";
const VEGA_LITE_URL = "https://vega.github.io/vega-lite/";
const RECHARTS_URL = "https://github.com/recharts/recharts";
//const BRIANNA_URL = "https://www.briannawimer.com/";

const About: React.FC = () => {
  return (
    <main className="about" aria-labelledby="about-title">
      <header className="about__hero">
        <div className="about__heroInner">
          <h1 id="about-title" className="about__title">
            Access is for Everyone
	  </h1>
          <p className="about__lede">
            Figures are accessibility aids for sighted people to understand abstract information. Extracting that abstract information allows us to make the same concepts accessible to anyone. STEM-Accessibility is a research-driven platform for making figures meaningfully accessible.
          </p>
        </div>
      </header>

      <div className="about__content">
        {/* Overview */}
        <section className="about__section" aria-labelledby="overview-title">
          <h2 id="overview-title" className="about__h2">
            The opportunity
          </h2>
          <p className="about__p">
            Figures—such as flowcharts, decision trees, process maps, and organizational charts—play a central role in how people learn, reason, and communicate. Yet they are still largely treated as static figures, leaving many  people without access to the information they convey. When they are described, those descriptions do not have the flexibility to meet different learning needs that the figures themselves provide.
          </p>
          <p className="about__p">
            STEM-Accessibility is built on the idea that accessibility improves when figure structure is made explicit. Instead of asking people to describe figures after the fact, where possible we treat figures as structured systems made up of
            nodes, relationships, and meaning. This allows a single figure to be expressed in multiple accessible
            forms, including long descriptions, keyboard-navigable views, and tactile or auditory outputs—without losing
            the underlying logic.
          </p>
        </section>

{/* Who it's for */}
        <section className="about__section" aria-labelledby="for-title">
          <h2 id="for-title" className="about__h2">
            Who benefits
          </h2>
          <p className="about__p">
            STEM-Accessibility is designed to make it easier to make STEM content accessible. 
            If you create, maintain, or are responsible for sharing figures—and need to provide accessible access to
            them without being an accessibility specialist or a domain expert—STEM-Accessibility provides structured support to
            make that possible. You can upload a figure, or a slide deck, and what you get back is a permalink that students can use to view the content in an accessible format best for them.
          </p>
<p className="about__p">
            STEM-Accessibility is also for disabled students and learners. Beyond choosing how to explore the content you receive, you can attach private study notes to specific parts of a figure, download editable source or accessible Word and LaTeX documents (including full lecture study bundles), test your own source files without signing in, or sign in to copy and edit figures and compare your changes with the original.
          </p>
        </section>


        {/* AI use */}
        <section className="about__section" aria-labelledby="ai-title">
          <h2 id="ai-title" className="about__h2">
            How AI is used
          </h2>
          <p className="about__p">
            AI models are available to help with this process, but not required: The underlying data structures can be directly edited as well. We also try provide local machine learning and local models in some cases, which guarantee no data exposure. For example, charts can be read by{" "}
            <a className="about__link" href={UNICHART_URL} target="_blank" rel="noopener noreferrer">
              UniChart<span className="sr-only"> (opens in a new tab)</span>
            </a> (<a className="about__link" href={UNICHART_PAPER_URL} target="_blank" rel="noopener noreferrer">
              paper (EMNLP 2023)<span className="sr-only"> (opens in a new tab)</span>)
            </a>
            . When external models are used, we restrict use to only those with a third-party verified zero data retention policy. These are strong guarantees, but be aware that nothing we use is currently FERPA approved.
          </p>
        </section>

        {/* Arboretum */}
	<section className="about__section" aria-labelledby="opensource-title">
	<h2 id="opensource-title"className="about__h2">
	Open source software and published papers this site is based on
	</h2>
        <section className="about__section" aria-labelledby="arboretum-title">
          <h3 id="arboretum-title" className="about__h3">
             Arboretum
          </h3>
          <p className="about__p">
            Support for trees, binary trees, linked lists, and arrays uses code and output designs from{" "}
            <a className="about__link" href={ARBORETUM_URL} target="_blank" rel="noopener noreferrer">
              Arboretum<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , an open-source tool for authoring accessible data structures, released under the MIT license.
            Arboretum was created by Ritesh Kanchi, Kaija Frierson, Venkatesh Potluri, Ronald Metoyer, Jennifer Mankoff, Miya Natsuhara, and Matt X. Wang.
          </p>
          <div className="about__callout" role="note" aria-label="Arboretum publication">
            <div className="about__calloutTitle">Arboretum paper</div>
            <a className="about__link" href={ARBORETUM_PAPER_URL} target="_blank" rel="noopener noreferrer">
              Read the Arboretum paper (ACM Digital Library)
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </section>
        {/* Olli */}
        <section className="about__section" aria-labelledby="olli-title">
          <h3 id="olli-title" className="about__h3">
            Olli
          </h3>
          <p className="about__p">
            The navigable chart on the Visualizations page is built with{" "}
            <a className="about__link" href={OLLI_URL} target="_blank" rel="noopener noreferrer">
              Olli<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , an open-source library from the MIT Visualization Group that turns a visualization into a structured
            outline that screen reader users can explore by keyboard, released under the BSD 3-Clause license. Olli
            lets you move from the whole chart down to individual values, jump to an axis, and open the underlying
            data as a table.
          </p>
          <div className="about__callout" role="note" aria-label="Olli documentation">
            <div className="about__calloutTitle">Olli documentation</div>
            <a className="about__link" href={OLLI_DOCS_URL} target="_blank" rel="noopener noreferrer">
              Read the Olli documentation
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </section>
        {/* Erie */}
        <section className="about__section" aria-labelledby="erie-title">
          <h3 id="erie-title" className="about__h3">
            Erie
          </h3>
          <p className="about__p">
            The sonified version of a chart, the sound and its spoken introduction, is made with{" "}
            <a className="about__link" href={ERIE_URL} target="_blank" rel="noopener noreferrer">
              Erie<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , an open-source declarative grammar for data sonification, released under the MIT license. Erie was
            created by Hyeok Kim, Yea-Seul Kim, and Jessica Hullman. The sound is made in your browser.
          </p>
          <div className="about__callout" role="note" aria-label="Erie documentation and paper">
            <div className="about__calloutTitle">Erie</div>
            <a className="about__link" href={ERIE_DOCS_URL} target="_blank" rel="noopener noreferrer">
              Read the Erie documentation
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <br />
            <a className="about__link" href={ERIE_PAPER_URL} target="_blank" rel="noopener noreferrer">
              Read the Erie paper (CHI 2024)
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
        </section>

        {/* Math */}
        <section className="about__section" aria-labelledby="math-title">
          <h3 id="math-title" className="about__h3">
            Math and braille
          </h3>
          <p className="about__p">
            Math written in a long description is drawn with{" "}
            <a className="about__link" href={MATHJAX_URL} target="_blank" rel="noopener noreferrer">
              MathJax<span className="sr-only"> (opens in a new tab)</span>
            </a>
            , which reads it aloud, lets people explore it piece by piece with the keyboard, and gives
            braille displays the Nemeth braille. The braille file of every figure uses uncontracted
            Unified English Braille for text and Nemeth Code for math, made with the{" "}
            <a className="about__link" href={SRE_URL} target="_blank" rel="noopener noreferrer">
              Speech Rule Engine<span className="sr-only"> (opens in a new tab)</span>
            </a>
            . Both are open source under the Apache 2.0 license.
          </p>
        </section>

        {/* Other open-source tools */}
        <section className="about__section" aria-labelledby="tools-title">
          <h3 id="tools-title" className="about__h3">
            Other open-source tools
          </h3>
          <ul className="about__list">
            <li>
              <a className="about__link" href={MERMAID_URL} target="_blank" rel="noopener noreferrer">
                Mermaid<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              (MIT) for writing flowcharts as text.
            </li>
            <li>
              <a className="about__link" href={REACT_FLOW_URL} target="_blank" rel="noopener noreferrer">
                React Flow<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              (MIT) for the visual editor.
            </li>
            <li>
              <a className="about__link" href={VEGA_LITE_URL} target="_blank" rel="noopener noreferrer">
                Vega-Lite<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              (BSD 3-Clause) to describe charts for Olli, and{" "}
              <a className="about__link" href={RECHARTS_URL} target="_blank" rel="noopener noreferrer">
                Recharts<span className="sr-only"> (opens in a new tab)</span>
              </a>{" "}
              (MIT) to draw them.
            </li>
          </ul>
        </section>
	</section>
        {/* ALT text (to be added) */}

        
        {/* Creator 
        <section className="about__section" aria-labelledby="creator-title">
          <h2 id="creator-title" className="about__h2">
            About the creator
          </h2>
          <p className="about__p">
            STEM-Accessibility was created by{" "}
            <a className="about__link" href={BRIANNA_URL} target="_blank" rel="noopener noreferrer">
              Brianna Wimer
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            , a Google PhD Fellow in Human-Computer Interaction whose research focuses on making diagrams and
            visualizations accessible to people with disabilities.
          </p>
        </section> */}
      </div>
    </main>
  );
};

export default About;
