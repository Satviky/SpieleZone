
import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Users,
  Clock,
  Trophy,
  Sparkles,
  Brain,
  BookOpen,
  Gamepad2,
} from "lucide-react";
import "./NPATIntro.css";

export default function NPATIntro() {
  return (
    <main className="npat-intro">

      {/* HERO */}
      <section className="npat-hero">
        <div className="npat-hero-glow" />

        <div className="npat-hero-content">
          <span className="npat-eyebrow">
            <Sparkles size={15} />
            A CLASSIC CHILDHOOD GAME
          </span>

          <h1>
            NAME. PLACE.
            <br />
            <span>ANIMAL. THING.</span>
          </h1>

          <p className="npat-tagline">
            Four categories. One letter. Endless possibilities.
          </p>

          <p className="npat-description">
            Remember those childhood days when a single letter
            could turn into an intense battle of creativity?
            Bring those memories back, challenge your friends,
            and prove who has the sharpest mind!
          </p>

          <Link
            to="/sayori/games/npat"
            className="npat-play-button"
          >
            <Gamepad2 size={20} />
            Play with Friends
            <ArrowRight size={19} />
          </Link>

          <div className="npat-hero-note">
            <span><Users size={15} /> Multiplayer fun</span>
            <span><Brain size={15} /> Think fast</span>
            <span><Trophy size={15} /> Score points</span>
          </div>
        </div>

        <div className="npat-letter-art">
          <div className="npat-letter npat-letter-one">N</div>
          <div className="npat-letter npat-letter-two">P</div>
          <div className="npat-letter npat-letter-three">A</div>
          <div className="npat-letter npat-letter-four">T</div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="npat-section">
        <div className="npat-section-heading">
          <span>THE FOUR CATEGORIES</span>
          <h2>Think of something!</h2>
          <p>Every round puts your vocabulary to the test.</p>
        </div>

        <div className="npat-category-grid">
          <article className="npat-category npat-name">
            <span>01</span>
            <div className="npat-category-icon">👤</div>
            <h3>Name</h3>
            <p>Think of a person's name.</p>
          </article>

          <article className="npat-category npat-place">
            <span>02</span>
            <div className="npat-category-icon">🌍</div>
            <h3>Place</h3>
            <p>Think of a city, country or place.</p>
          </article>

          <article className="npat-category npat-animal">
            <span>03</span>
            <div className="npat-category-icon">🐯</div>
            <h3>Animal</h3>
            <p>Think of an animal.</p>
          </article>

          <article className="npat-category npat-thing">
            <span>04</span>
            <div className="npat-category-icon">💡</div>
            <h3>Thing</h3>
            <p>Think of an everyday object.</p>
          </article>
        </div>
      </section>

      {/* HOW TO PLAY */}
      <section className="npat-how">
        <div className="npat-section-heading">
          <span>HOW IT WORKS</span>
          <h2>Easy to learn. Hard to master.</h2>
          <p>Get ready for a battle of words and wits.</p>
        </div>

        <div className="npat-steps">
          <article>
            <span>01</span>
            <h3>Get a letter</h3>
            <p>A letter is selected for the round.</p>
          </article>

          <article>
            <span>02</span>
            <h3>Fill the categories</h3>
            <p>Come up with a Name, Place, Animal and Thing.</p>
          </article>

          <article>
            <span>03</span>
            <h3>Beat the clock</h3>
            <p>Complete your answers before time runs out.</p>
          </article>

          <article>
            <span>04</span>
            <h3>Earn your points</h3>
            <p>Compare answers and find the winner.</p>
          </article>
        </div>
      </section>

      {/* CTA */}
      <section className="npat-final-cta">
        <Sparkles size={25} />
        <h2>Ready to bring back the memories?</h2>
        <p>
          Gather your friends, pick your letters,
          and let the word battle begin!
        </p>

        <Link
          to="/sayori/games/npat"
          className="npat-play-button"
        >
          Play with Friends <ArrowRight size={19} />
        </Link>
      </section>

      <footer className="npat-footer">
        <span>SPIELEZONE · SAYORI</span>
        <span>Made for friends. Inspired by childhood.</span>
      </footer>

    </main>
  );
}
