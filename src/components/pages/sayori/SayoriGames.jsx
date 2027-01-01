
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight, ArrowUpRight, Search, Gamepad2, Swords, Grid3X3, Sparkles, Users, Ship, Clock3, Shapes, Heart,
} from "lucide-react";
import "./SayoriGames.css";

// IMPORTANT:
// Change these two paths to the actual existing game routes in your App.js.
const games = [
  {
    id: "battleship",
    title: "Battleship",
    description:
      "Hide your fleet, hunt down your opponent, and become the master of the seas.",
    categories: ["Strategy", "2 Players"],
    players: "2 Players",
    status: "Available",
    icon: Ship,
    color: "blue",
    href: "/sayori/games/battleship",
    featured: true,
  },
  {
    id: "connect-four",
    title: "Connect Four",
    description:
      "Drop your discs, plan your moves, and connect four before your opponent.",
    categories: ["Simple Fun", "2 Players", "Strategy"],
    players: "2 Players",
    status: "Available",
    icon: Grid3X3,
    color: "pink",
    href: "/sayori/games/c4",
    featured: true,
  },

  {
    id: "name-place-animal-thing",
    title: "Name, Place, Animal, Thing",
    description:
      "A nostalgic word game! Race against time, think fast, and test your vocabulary with friends.",
    categories: ["Simple Fun", "Multiplayer"],
    players: "2+ Players",
    status: "Available",
    icon: Shapes,
    color: "pink",
    href: "/sayori/games/npat",
    featured: true,
  },

];

const comingSoon = [
  {
    title: "More Multiplayer Games",
    description: "New ways to challenge your friends are on the way.",
    icon: Users,
  },
  {
    title: "More Strategy Games",
    description: "Think ahead, plan carefully, and outsmart everyone.",
    icon: Swords,
  },
];

const categories = ["All Games", "Multiplayer", "Strategy", "Simple Fun", "2 Players"];

const containerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" },
  },
};

function GameCard({ game }) {
  const Icon = game.icon;

  return (
    <motion.article
      variants={itemVariants}
      className={`sg-game-card sg-${game.color}`}
      whileHover={{ y: -6 }}
      transition={{ duration: 0.2 }}
    >
      <div className="sg-card-art">
        <div className="sg-art-glow" />
        <div className="sg-art-icon">
          <Icon size={64} strokeWidth={1.2} />
        </div>

        {/* <span className="sg-card-category">{game.category}</span> */}
        <div className="sg-card-categories">
          {game.categories.map((category) => (
            <span key={category} className="sg-card-category">
              {category}
            </span>
          ))}
        </div>

        <span className="sg-card-featured">
          🚀 FEATURED
        </span>
      </div>

      <div className="sg-card-content">
        <div className="sg-card-meta">
          <span>
            <Users size={13} /> {game.players}
          </span>
          <span className="sg-available">
            <span className="sg-status-dot" />
            Available
          </span>
        </div>

        <h3>{game.title}</h3>
        <p>{game.description}</p>

        <Link to={game.href} className="sg-play-link">
          Play game <ArrowUpRight size={17} />
        </Link>
      </div>
    </motion.article>
  );
}

export default function SayoriGames() {
  const [activeCategory, setActiveCategory] = useState("All Games");
  const [search, setSearch] = useState("");

  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      // const matchesCategory =
      //   activeCategory === "All Games" ||
      //   game.category === activeCategory;
      const matchesCategory =
        activeCategory === "All Games" ||
        game.categories.includes(activeCategory);

      const matchesSearch =
        game.title.toLowerCase().includes(search.toLowerCase()) ||
        game.description.toLowerCase().includes(search.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, search]);

  return (
    <main className="sayori-games">

      {/* HERO */}

      <section className="sg-hero">
        <div className="sg-hero-glow sg-glow-one" />
        <div className="sg-hero-glow sg-glow-two" />

        <div className="sg-hero-content">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="sg-eyebrow">
              🚀 SHADOWVEIL STUDIOZ PRESENTS
            </div>

            <h1 className="sg-hero-title">
              Games are better
              <br />
              played on <span>Sayori.</span>
            </h1>

            <p className="sg-hero-description">
              Discover, compete, and have fun.
              Your next favourite game is just one click away.
            </p>

            <div className="sg-hero-actions">
              <a href="#collection" className="sg-primary-button">
                Explore games <ArrowRight size={17} />
              </a>

              <a href="#featured" className="sg-secondary-button">
                Discover featured
              </a>
            </div>

            <div className="sg-hero-note">
              <span><Gamepad2 size={15} /> Browser games</span>
              <span><Users size={15} /> Play with friends</span>
              <span><Heart size={15} /> Made with care</span>
            </div>
          </motion.div>
        </div>

        <div className="sg-hero-decoration">
          <div className="sg-floating-card sg-float-one">
            <Ship size={28} />
            <span>BATTLESHIPS</span>
          </div>

          <div className="sg-floating-card sg-float-two">
            <Grid3X3 size={28} />
            <span>CONNECT FOUR</span>
          </div>

          <div className="sg-decoration-circle" />
          <a href="https://www.gsatvik.in/shadowveil-studioz/sayori">
            <img
              src="https://www.gsatvik.in/images/sayori/Sayori-spiderman-outfit.png"
              alt="Sayori"
              className="sg-sayori-image"
            />
          </a>
          <div className="sg-decoration-ring" />
        </div>
      </section>

      {/* COLLECTION STATS */}

      <section className="sg-stats">
        <div>
          <strong>{games.length.toString().padStart(2, "0")}</strong>
          <span>Available games</span>
        </div>

        <div>
          <strong>∞</strong>
          <span>More adventures ahead</span>
        </div>

        <div>
          <a href="https://www.gsatvik.in/shadowveil-studioz/sayori">
            <strong>35+</strong>
          </a>
          <a href="https://www.gsatvik.in/shadowveil-studioz/sayori">
            <span>Games on Bot</span>
          </a>
        </div>
      </section>

      {/* FEATURED */}

      <section className="sg-section" id="featured">
        <div className="sg-section-heading">
          <div>
            <span className="sg-section-label">HANDPICKED FOR YOU</span>
            <h2>Featured games<span>.</span></h2>
            <p>Start with something worth playing.</p>
          </div>

          <div className="sg-heading-icon">
            <Sparkles size={22} />
          </div>
        </div>

        <motion.div
          className="sg-game-grid"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
        >
          {games.filter((game) => game.featured).map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </motion.div>
      </section>

      {/* ALL GAMES */}

      <section className="sg-section sg-collection" id="collection">
        <div className="sg-section-heading">
          <div>
            <span className="sg-section-label">THE COLLECTION</span>
            <h2>Find your next game<span>.</span></h2>
            <p>Explore everything currently available on Sayori.</p>
          </div>

          <div className="sg-heading-icon">
            <Shapes size={22} />
          </div>
        </div>

        <div className="sg-filter-bar">
          <div className="sg-categories">
            {categories.map((category) => (
              <button
                key={category}
                className={
                  activeCategory === category ? "active" : ""
                }
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="sg-search">
            <Search size={17} />
            <input
              type="text"
              placeholder="Find a game..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {filteredGames.length > 0 ? (
          <motion.div
            className="sg-game-grid"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </motion.div>
        ) : (
          <div className="sg-empty">
            <Search size={30} />
            <h3>No games found</h3>
            <p>Try another search or category.</p>
          </div>
        )}
      </section>

      {/* COMING SOON */}

      <section className="sg-section sg-coming">
        <div className="sg-section-heading">
          <div>
            <span className="sg-section-label">THE ADVENTURE CONTINUES</span>
            <h2>More is coming<span>.</span></h2>
            <p>We're always working on something new.</p>
          </div>

          <div className="sg-heading-icon">
            <Clock3 size={22} />
          </div>
        </div>

        <div className="sg-coming-grid">
          {comingSoon.map((item, index) => {
            const Icon = item.icon;

            return (
              <motion.div
                key={item.title}
                className="sg-coming-card"
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.12 }}
              >
                <div className="sg-coming-icon">
                  <Icon size={25} />
                </div>

                <div>
                  <span className="sg-coming-label">IN DEVELOPMENT</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>

                <Sparkles className="sg-coming-sparkle" size={18} />
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* FOOTER BANNER */}

      <section className="sg-footer-banner">
        <div>
          <span className="sg-section-label">A SHADOWVEIL STUDIOZ PROJECT</span>
          <h2>Ready for another round?</h2>
          <p>
            Gather your friends. Pick a game. Let the fun begin.
          </p>
        </div>

        <a href="#collection" className="sg-primary-button">
          Explore collection <ArrowRight size={17} />
        </a>
      </section>

      <footer className="sg-footer">
        <span>© {new Date().getFullYear()} Shadowveil Studioz</span>
        <span>Sayori Web Games · Made for players.</span>
      </footer>

    </main>
  );
}
