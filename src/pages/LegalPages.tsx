import React from "react";
import { Link } from "react-router-dom";
import "./styles/AboutPage.css";

const CONTACT_EMAIL = "stem-accessibility@uw.edu";
const UPDATED = "December 31, 2026";

function Page({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <main className="about" aria-labelledby={id}>
      <header className="about__hero">
        <div className="about__heroInner">
          <h1 id={id} className="about__title">
            {title}
          </h1>
          <p className="about__lede">Last updated {UPDATED}.</p>
        </div>
      </header>
      <div className="about__content">{children}</div>
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="about__section" aria-labelledby={id}>
      <h2 id={id} className="about__h2">
        {title}
      </h2>
      {children}
    </section>
  );
}

const Contact = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export function PrivacyPage() {
  return (
    <Page id="privacy-title" title="Privacy policy">
      <Section id="privacy-who" title="Who we are">
        <p className="about__p">
          STEM-Accessibility is a research project at the University of Washington that helps make figures in STEM
          courses accessible. Questions: <Contact />.
        </p>
      </Section>

      <Section id="privacy-collect" title="What we store">
        <ul>
          <li>
            <strong>Your account.</strong> Your email address and, if you gave one, your name. Passwords for email accounts are handled by our sign-in provider, Supabase. If you use{" "}
            <em>Continue with Google</em>, Google tells us your email address and name. We never see your Google
            password. 
          </li>
          <li>
            <strong>Your figures.</strong> We store images you upload, the figures, alt text and descriptions made from
            them, slide decks you upload, and any notes you write.
          </li>
          <li>
            <strong>Your settings.</strong> How you like figures shown and which download formats you prefer.
          </li>
          <li>
            <strong>In your browser.</strong> The site stores a few things on your device: your sign-in, and if you are not signed in, a
            token that lets you keep a figure you tried without an account and your notes
            for each figure. We do not use advertising or analytics trackers.
          </li>
        </ul>
      </Section>

      <Section id="privacy-ai" title="Who else handles it">
        <p className="about__p">To run the site we use cloud services:</p>
        <ul>
          <li>
            <strong>Supabase.</strong> Sign-in and the database.
          </li>
          <li>
            <strong>Google.</strong> Sign-in if you choose it, and Google Cloud, which runs our server.
          </li>
          <li>
            <strong>Vercel.</strong> Serves the website.
          </li>
          <li>
            <strong>AI models, through OpenRouter.</strong> When you give permission, an image, and any text
            around it, is sent to an AI model. Images sent for processing are cleared from our job queue shortly after
            the result is ready.
          </li>
        </ul>
        <p className="about__p">We do not sell your information.</p>
      </Section>

      <Section id="privacy-choices" title="Your choices">
        <ul>
          <li>You can make a figure private, or delete it, at any time from your dashboard.</li>
          <li>
            You can ask us to delete your account and everything linked to it,  by writing to <Contact />.
          </li>
          <li>Using the site without an account keeps your work on your device and in a short-lived guest figure.</li>
        </ul>
      </Section>

      <Section id="privacy-changes" title="Changes">
        <p className="about__p">
          If this changes in a way that matters, we will update the date above. Our{" "}
          <Link to="/terms">terms of use</Link> also apply.
        </p>
      </Section>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page id="terms-title" title="Terms of use">
      <Section id="terms-what" title="What this is">
        <p className="about__p">
          STEM-Accessibility is a research project at the University of Washington. It is offered as it is, free of
          charge, and while we work to keep it available and correct, we make no promise that it will always be either.
        </p>
      </Section>

      <Section id="terms-yours" title="Your content">
        <ul>
          <li>You keep ownership of what you upload and write.</li>
          <li>
            You allow us to store it, process it (including sending it to AI models) and show it as you choose with
            the sharing setting. See the <Link to="/privacy">privacy policy</Link>.
          </li>
          <li>
            Only upload things you have the right to use. Do not upload other people&rsquo;s private information, and
            do not share a figure publicly if it contains private information.
          </li>
        </ul>
      </Section>

      <Section id="terms-use" title="Using the site">
        <ul>
          <li>Do not use the site to break the law, to harm others, or to overload or attack it.</li>
          <li>Do not try to get into other people&rsquo;s accounts or private figures.</li>
          <li>
            Anyone can report a public figure from its page. We may remove public content, or close an account, that
            breaks these terms.
          </li>
        </ul>
      </Section>

      <Section id="terms-ai" title="Descriptions made by AI">
        <p className="about__p">
          Alt text and descriptions made by AI can be wrong. They are a starting point. Check them before you rely on
          them for a course, an exam or an assignment, especially for equations, circuits and data.
        </p>
      </Section>

      <Section id="terms-liability" title="No guarantee">
        <p className="about__p">
          The site comes without warranty of any kind, and the University of Washington and the project team are not
          responsible for losses that come from using it. Keep your own copy of anything important.
        </p>
      </Section>

      <Section id="terms-contact" title="Contact and changes">
        <p className="about__p">
          Write to <Contact /> with questions. We may update these terms and will change the date above when we do.
          If you find an accessibility barrier, tell us the same way; see also our{" "}
          <a href="https://github.com/stem-accessibility/frontend/blob/main/ACCESSIBILITY.md">accessibility statement</a>.
        </p>
      </Section>
    </Page>
  );
}
