import Image from "next/image";
import { site } from "@/data/site";
import MailingList from "@/components/MailingList";
import { Apple, Arrow, Heart, Instagram, Mail, Play, Sparkle, Spotify, TikTok, WhatsApp, YouTube } from "@/components/Icons";

const nav = ["Home", "Music", "Video", "About", "Game", "Support", "Gallery"];
const gallery = [
  { src: "/images/vocal.jpg", alt: "DARL vocalist" },
  { src: "/images/guitar.jpg", alt: "DARL guitarist" },
  { src: "/images/bass.jpg", alt: "DARL bassist" },
  { src: "/images/keys.jpg", alt: "DARL keyboardist" },
  { src: "/images/drums.jpg", alt: "DARL drummer" },
  { src: "/images/band-wide.jpg", alt: "DARL live" },
];

function Socials({ className = "" }: { className?: string }) {
  const s = site.socials;
  return (
    <div className={`socials ${className}`}>
      <a href={s.spotify} target="_blank" rel="noopener" aria-label="Spotify"><Spotify /></a>
      <a href={s.youtube} target="_blank" rel="noopener" aria-label="YouTube"><YouTube /></a>
      <a href={s.instagram} target="_blank" rel="noopener" aria-label="Instagram"><Instagram /></a>
      <a href={s.tiktok} target="_blank" rel="noopener" aria-label="TikTok"><TikTok /></a>
      <a href={`https://wa.me/${site.contact.whatsapp}`} target="_blank" rel="noopener" aria-label="WhatsApp"><WhatsApp /></a>
      <a href={`mailto:${site.contact.email}`} aria-label="Email"><Mail /></a>
    </div>
  );
}

export default function Home() {
  return (
    <>
      <div className="topbar">
      <header className="nav">
        <a href="#home" className="logo">DARL <Sparkle className="logo-star" /></a>
        <a href={site.donate.url} target="_blank" rel="noopener" className="nav-support"><Heart className="i" /> Support us</a>
        <nav className="nav-links">
          {nav.map((n) => (
            <a key={n} href={`#${n.toLowerCase()}`} className={n === "Home" ? "active" : ""}>{n}</a>
          ))}
        </nav>
        <Socials className="nav-socials" />
      </header>
      <a href="https://langkahsuka.art/studio" target="_blank" rel="noopener" className="ls-strip" aria-label="LS Studio - create AI videos">
        <img src="/images/ls-studio-strip.jpg" alt="LS Studio" />
      </a>
      </div>

      <main>
        <section id="home" className="hero">
          <Image src="/images/hero.jpg" alt="DARL band" fill priority sizes="100vw" className="hero-img" />
          <div className="hero-shade" />
          <div className="hero-content">
            <p className="eyebrow"><Sparkle className="eyebrow-star" />{site.genres.join(" • ")}</p>
            <h1 className="hero-title">DARL</h1>
            <p className="hero-tagline">{site.tagline.map((l) => <span key={l}>{l}</span>)}</p>
            <div className="hero-ctas">
              <a href="#music" className="btn btn-pink"><Play className="i" /> Listen to music</a>
              <a href={site.video.url} target="_blank" rel="noopener" className="btn btn-ghost"><Play className="i" /> Watch video</a>
            </div>
          </div>
          <blockquote className="hero-quote">
            <span className="q">“</span>{site.quote}<span className="q">”</span>
          </blockquote>
          <a href="#music" className="scroll">Scroll<span>↓</span></a>
        </section>

        <section className="ls-promo" aria-label="Powered by LS Studio">
          <a href="https://langkahsuka.art/studio" target="_blank" rel="noopener" className="ls-promo-inner">
            <div className="ls-promo-img">
              <Image src="/images/ls-studio-banner.jpg" alt="LS Studio" fill sizes="(max-width: 700px) 100vw, 60vw" />
            </div>
            <div className="ls-promo-text">
              <p className="ls-promo-eyebrow">Powered by LS Studio</p>
              <h2 className="ls-promo-title">Create your own AI music videos</h2>
              <p className="ls-promo-copy">Turn your ideas, photos and songs into video clips with AI.</p>
              <span className="ls-promo-cta">Try LS Studio <Arrow className="i" /></span>
            </div>
          </a>
        </section>

        <div className="cards">
          <section id="music" className="card release">
            <h2 className="label">New release</h2>
            <iframe className="spotify" src={site.release.spotifyEmbed} height="352" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="DARL on Spotify" />
            <div className="platforms">
              <a href={site.release.spotifyUrl} target="_blank" rel="noopener"><Spotify className="i" /> Spotify</a>
              <a href={site.video.url} target="_blank" rel="noopener"><YouTube className="i" /> YouTube</a>
              {site.socials.appleMusic ? <a href={site.socials.appleMusic} target="_blank" rel="noopener"><Apple className="i" /> Apple Music</a> : null}
            </div>
          </section>

          <section id="video" className="card video">
            <h2 className="label">Music video</h2>
            <div className="yt">
              <iframe src={`https://www.youtube-nocookie.com/embed/${site.video.youtubeId}`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen title="DARL music video" />
            </div>
            <a href={site.video.url} target="_blank" rel="noopener" className="link">Watch on YouTube <Arrow className="i" /></a>
          </section>

          <section id="about" className="card about">
            <h2 className="label">About DARL</h2>
            <p>{site.about}</p>
            <a href="#support" className="btn btn-outline-pink sm">Support us</a>
          </section>
        </div>

        <section id="game" className="support">
          <div className="support-inner">
            <Play className="support-icon" />
            <div>
              <h2 className="support-title">DARL Fighter</h2>
              <p>Game lawan 1 lawan 1 — Elma vs Tiara. Main dengan CPU atau lawan kawan secara online.</p>
            </div>
            <a href="/fighter" className="btn btn-pink"><Play className="i" /> Main sekarang</a>
          </div>
        </section>

        <section id="support" className="support">
          <div className="support-inner">
            <Heart className="support-icon" />
            <div>
              <h2 className="support-title">{site.donate.title}</h2>
              <p>{site.donate.text}</p>
            </div>
            <a href={site.donate.url} target="_blank" rel="noopener" className="btn btn-pink"><Heart className="i" /> Donate on Sociabuzz</a>
          </div>
        </section>

        <section id="gallery" className="card gallery-wrap">
          <div className="gallery-head">
            <h2 className="label">Gallery</h2>
            <a href={site.socials.instagram} target="_blank" rel="noopener" className="link">View gallery <Arrow className="i" /></a>
          </div>
          <div className="gallery">
            {gallery.map((g) => (
              <div key={g.src} className="g-item">
                <Image src={g.src} alt={g.alt} fill sizes="(max-width: 700px) 50vw, 16vw" />
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer id="contact" className="footer">
        <div className="footer-logo">DARL</div>
        {site.mailingListAction || site.email ? (
          <>
            <p className="footer-copy">Join our mailing list<br />for updates and new music.</p>
            <MailingList />
          </>
        ) : (
          <div className="footer-follow">
            <p className="footer-copy">Follow DARL for<br />updates and new music.</p>
            <Socials />
          </div>
        )}
        <div className="footer-meta">
          {site.email ? <a href={`mailto:${site.email}`}>Booking: {site.email}</a> : null}
          <a href="https://langkahsuka.art">Part of Langkahsuka</a>
          <span>© {new Date().getFullYear()} DARL. All rights reserved.</span>
        </div>
      </footer>
    </>
  );
}
