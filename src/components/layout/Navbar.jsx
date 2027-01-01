
import { Link, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import styles from './Navbar.module.css';

function trackGameStart(gameName) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', 'game_start', {
      game_name: gameName,
    });
  }
}

const games = [
  { name: '2048', path: '/tzfe', tracking: '2048' },
  { name: 'Snake Game', path: '/Snake', tracking: 'Snake' },
  { name: 'Hangman', path: '/HangMan', tracking: 'hangman' },
  { name: 'Ghost Code', path: '/ghost-code' },
  { name: 'Name Place Animal Thing', path: '/npat', tracking: 'name-place-animal-thing' },
  { name: 'Memory Puzzle', path: '/memory', tracking: 'memorypuzzle' },
  { name: 'NeonDodge3d', path: '/neondodge3d', tracking: 'neondodge3d' },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  const gameLink = (game, className = '') => (
    <Link
      key={game.path}
      to={game.path}
      className={className}
      onClick={() => {
        if (game.tracking) trackGameStart(game.tracking);
        setOpen(false);
        setMoreOpen(false);
      }}
    >
      {game.name}
    </Link>
  );

  return (
    <header className={styles.header}>
      <nav className={styles.navbar}>
        <Link to="/" className={styles.brand} onClick={() => setOpen(false)}>
          Spiele<span>Zone</span>
        </Link>

        {/* Desktop navigation */}
        <div className={styles.desktopNav}>
          <div className={styles.navLinks}>
            <Link to="/" className={styles.navLink}>
              Home
            </Link>

            {gameLink(games[0], styles.navLink)}
            {gameLink(games[1], styles.navLink)}
            {gameLink(games[2], styles.navLink)}

            <div className={styles.dropdown}>
              <button
                type="button"
                className={styles.dropdownButton}
                onClick={() => setMoreOpen(!moreOpen)}
                aria-expanded={moreOpen}
              >
                More Games
              </button>

              {moreOpen && (
                <div className={styles.dropdownMenu}>
                  {games.slice(3).map((game) =>
                    gameLink(game, styles.dropdownLink)
                  )}
                </div>
              )}
            </div>
          </div>

          <Link to="/sayori/games" className={styles.sayoriLink}>
            Sayori
          </Link>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className={styles.menuButton}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </nav>

      {/* Mobile navigation */}
      {open && (
        <div className={styles.mobileMenu}>
          <Link to="/" onClick={() => setOpen(false)}>
            Home
          </Link>

          {games.map((game) => gameLink(game, styles.mobileLink))}

          <div className={styles.mobileDivider} />

          <Link
            to="/sayori/games"
            className={styles.mobileSayori}
            onClick={() => setOpen(false)}
          >
            Sayori
          </Link>
        </div>
      )}
    </header>
  );
}
