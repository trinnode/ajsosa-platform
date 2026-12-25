"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";

const AmbientSculpture = dynamic(() => import("@/components/ambient-sculpture"), { ssr: false, loading: () => <div className="ambient-sculpture ambient-fallback" /> });
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Award, CalendarDays, ChevronDown,
  CircleArrowUpRight, Fingerprint, HeartHandshake, Landmark, Menu, MoveUpRight,
  ShieldCheck, Sparkles, Users, Wallet, X, BookOpen, ScanLine,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";

const navItems = [
  { label: "Our story", href: "#story" },
  { label: "Community", href: "#community" },
  { label: "What we do", href: "#pillars" },
  { label: "News & events", href: "#journal" },
];

const pillars = [
  { number: "01", icon: Fingerprint, title: "A recognised identity", copy: "One trusted membership identity, with a digital card and credentials that can be verified wherever life takes you.", tone: "lavender" },
  { number: "02", icon: Users, title: "A community that stays close", copy: "Find your graduating set, reconnect with old friends and discover the people shaping our community today.", tone: "peach" },
  { number: "03", icon: Landmark, title: "An association with a clear record", copy: "Meetings, decisions, leadership and association history kept in one accessible institutional home.", tone: "blue" },
  { number: "04", icon: HeartHandshake, title: "A hand in the next chapter", copy: "Give time, share knowledge, support welfare and help turn collective ideas into lasting work.", tone: "green" },
];

const events = [
  { month: "JAN", day: "18", type: "Association gathering", title: "A new year, one AJSOSA", place: "Kafanchan · Main gathering", color: "violet" },
  { month: "FEB", day: "08", type: "Community programme", title: "The alumni connection forum", place: "Online and in person", color: "blue" },
  { month: "MAR", day: "22", type: "Set reunion", title: "Set conversations and reunion", place: "Details to be announced", color: "rose" },
];

function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: reduce ? 0 : 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

function Navigation() {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand" aria-label="AJSOSA home">
          <span className="brand-mark"><span>A</span><i /></span>
          <span className="brand-word">AJSOSA<small>ALUMNI ASSOCIATION</small></span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.map((item) => <Link key={item.label} href={item.href}>{item.label}</Link>)}
        </nav>
        <div className="header-actions">
          <Link href="/login" className="login-link">Member sign in</Link>
          <Link href="/register" className="button button-dark header-join">Become a member <ArrowUpRight size={15} /></Link>
        </div>
        <button className="mobile-toggle" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <AnimatePresence>
        {open && <motion.nav className="mobile-nav" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: .28 }}>
          {navItems.map((item) => <Link key={item.label} href={item.href} onClick={() => setOpen(false)}>{item.label}<ArrowUpRight size={16} /></Link>)}
          <Link href="/login" onClick={() => setOpen(false)}>Member sign in <ArrowUpRight size={16} /></Link>
          <Link href="/register" className="mobile-register" onClick={() => setOpen(false)}>Become a member <ArrowUpRight size={16} /></Link>
        </motion.nav>}
      </AnimatePresence>
    </header>
  );
}

function Hero() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const imageY = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "22%"]);
  const imageScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.12]);
  const copyY = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "18%"]);

  return (
    <section className="hero" ref={ref}>
      <div className="hero-grain" />
      <div className="hero-orbit orbit-one" />
      <div className="hero-orbit orbit-two" />
      <motion.div className="hero-image" style={{ y: imageY, scale: imageScale }} />
      <div className="hero-shade" />
      <div className="hero-topline">
        <span><i /> THE OLD STUDENTS ASSOCIATION</span>
        <span className="hero-edition">KAFANCHAN · EST. IN COMMUNITY</span>
      </div>
      <motion.div className="hero-content" style={{ y: copyY }}>
        <Reveal>
          <p className="eyebrow eyebrow-light"><span /> A shared history. A living community.</p>
        </Reveal>
        <Reveal delay={0.12}>
          <h1>Some connections<br />are <em>for life.</em></h1>
        </Reveal>
        <Reveal delay={0.22}>
          <p className="hero-description">We are more than the years we spent together. We are the people, the memories and the possibilities that keep bringing us back.</p>
        </Reveal>
        <Reveal delay={0.3}>
          <div className="hero-buttons">
            <Link href="/register" className="button button-light">Find your place <ArrowUpRight size={17} /></Link>
            <Link href="#story" className="text-link text-link-light">Discover AJSOSA <ArrowRight size={16} /></Link>
          </div>
        </Reveal>
      </motion.div>
      <div className="hero-caption"><span>01 / 04</span><span>ROOTED IN KAFANCHAN, CONNECTED EVERYWHERE</span></div>
      <a className="scroll-cue" href="#story"><span>SCROLL TO EXPLORE</span><ArrowDown size={15} /></a>
      <div className="hero-side-note">TOGETHER, THROUGH EVERY CHAPTER</div>
    </section>
  );
}

function Story() {
  return (
    <section className="story-section section-pad" id="story">
      <div className="story-grid">
        <Reveal className="story-intro">
          <p className="eyebrow"><span /> THE AJSOSA STORY</p>
          <h2>One beginning.<br /><em>Many journeys.</em></h2>
          <p className="story-lead">The years may have taken us in different directions. The bond that began here gives us a reason to keep finding our way back.</p>
          <Link href="/about" className="underlined-link">A little more about us <ArrowUpRight size={16} /></Link>
        </Reveal>
        <Reveal delay={0.16} className="story-visual">
          <div className="story-photo story-photo-main" />
          <div className="story-photo story-photo-detail" />
          <div className="story-seal"><span>ONE COMMUNITY</span><strong>A</strong><span>ALWAYS CONNECTED</span></div>
          <div className="story-photo-caption">A bond beyond the school years <span>✳</span></div>
        </Reveal>
      </div>
      <div className="story-foot">
        <span>OUR PAST IS A FOUNDATION.</span>
        <span>OUR FUTURE IS A SHARED RESPONSIBILITY.</span>
      </div>
    </section>
  );
}

function Pillars() {
  return (
    <section className="pillars-section section-pad" id="pillars">
      <div className="section-heading">
        <Reveal>
          <p className="eyebrow eyebrow-light"><span /> THE AJSOSA EXPERIENCE</p>
          <h2>A place to belong.<br /><em>A reason to take part.</em></h2>
        </Reveal>
        <Reveal delay={0.12}><p className="section-heading-note">A stronger alumni association is built through everyday connections, shared responsibility and the small things we do for one another.</p></Reveal>
      </div>
      <div className="pillar-grid">
        {pillars.map((item, index) => {
          const Icon = item.icon;
          return <Reveal key={item.number} delay={index * 0.08}>
            <article className={`pillar-card pillar-${item.tone}`}>
              <div className="pillar-top"><span>{item.number} / 04</span><Icon size={23} strokeWidth={1.5} /></div>
              <div className="pillar-bottom"><h3>{item.title}</h3><p>{item.copy}</p><span className="pillar-arrow"><ArrowUpRight size={17} /></span></div>
            </article>
          </Reveal>;
        })}
      </div>
      <div className="pillars-bottom"><span>THE THINGS THAT KEEP US CONNECTED</span><span>SCROLL TO DISCOVER <ArrowDown size={13} /></span></div>
    </section>
  );
}

function Community() {
  return (
    <section className="community-section section-pad" id="community">
      <div className="community-top">
        <Reveal><p className="eyebrow"><span /> THE PEOPLE MAKE THE PLACE</p><h2>Every set has a story.<br /><em>Every member matters.</em></h2></Reveal>
        <Reveal delay={0.12}><p>From the earliest graduating sets to the newest members, AJSOSA brings generations together in one thoughtful, connected community.</p><Link href="/community" className="underlined-link">Explore the community <ArrowUpRight size={16} /></Link></Reveal>
      </div>
      <Reveal className="set-feature">
        <div className="set-image" />
        <div className="set-panel">
          <span className="set-kicker">A COMMUNITY OF GENERATIONS</span>
          <strong>1999 <i>·</i> 2026</strong>
          <h3>Different years.<br /><em>One shared identity.</em></h3>
          <p>Find your set, reconnect with familiar names and meet the people carrying the AJSOSA story forward.</p>
          <Link href="/community" className="button button-dark">Meet the community <ArrowUpRight size={16} /></Link>
          <div className="set-panel-index">AJSOSA / COMMUNITY / 01</div>
        </div>
      </Reveal>
      <div className="set-carousel-heading"><div><span className="workspace-kicker">FIND YOUR GRADUATING SET</span><p>Every year has a place here.</p></div><div className="carousel-controls"><button aria-label="Previous graduating sets" onClick={()=>document.getElementById("set-carousel")?.scrollBy({left:-320,behavior:"smooth"})}><ArrowLeft size={17}/></button><button aria-label="Next graduating sets" onClick={()=>document.getElementById("set-carousel")?.scrollBy({left:320,behavior:"smooth"})}><ArrowRight size={17}/></button></div></div>
      <div className="set-carousel" id="set-carousel">
        {["1999","2000","2001","2002","2003","2004","2006","2007","2008","2009","2010","2014","2016"].map((year,index)=><Link href="/community" className={`set-tile set-tile-${index%4}`} key={year}><span>GRADUATING SET</span><strong>{year}</strong><small>Find your community <ArrowUpRight size={13}/></small></Link>)}
      </div>
    </section>
  );
}

function Events() {
  const [active, setActive] = useState(0);
  return (
    <section className="events-section section-pad" id="journal">
      <div className="events-heading">
        <Reveal><p className="eyebrow"><span /> THE AJSOSA JOURNAL</p><h2>Life happens.<br /><em>Stay in the loop.</em></h2></Reveal>
        <Reveal delay={0.1}><Link href="/news" className="underlined-link">All news and notices <ArrowUpRight size={16} /></Link></Reveal>
      </div>
      <div className="event-layout">
        <div className="event-list">
          {events.map((event, index) => <button className={`event-row ${active === index ? "event-active" : ""}`} key={event.title} onClick={() => setActive(index)}>
            <span className="event-date"><small>{event.month}</small><strong>{event.day}</strong></span>
            <span className="event-copy"><small>{event.type}</small><strong>{event.title}</strong><span>{event.place}</span></span>
            <span className="event-arrow"><ArrowUpRight size={19} /></span>
          </button>)}
        </div>
        <div className={`event-art event-art-${events[active].color}`}>
          <div className="event-art-orbit" />
          <div className="event-art-label">AJSOSA / GATHER / {String(active + 1).padStart(2, "0")}</div>
          <div className="event-art-center"><CalendarDays size={35} strokeWidth={1.1} /><span>{events[active].month}</span><strong>{events[active].day}</strong></div>
          <div className="event-art-bottom"><span>{events[active].type}</span><ArrowUpRight size={18} /></div>
        </div>
      </div>
    </section>
  );
}

function Membership() {
  return (
    <section className="membership-section">
      <div className="membership-text">
        <Reveal><p className="eyebrow eyebrow-light"><span /> YOUR AJSOSA IDENTITY</p><h2>Make your place<br />in the <em>story.</em></h2><p>Your membership is more than a number. It is your recognised place in a community that remembers where it began and looks forward together.</p><Link href="/register" className="button button-light">Start your membership <ArrowUpRight size={17} /></Link></Reveal>
      </div>
      <Reveal delay={0.18} className="membership-card-wrap">
        <div className="member-card">
          <div className="member-card-top"><div className="member-mini-mark">A</div><span>OLD STUDENTS ASSOCIATION<br /><b>KAFANCHAN</b></span><ScanLine size={26} /></div>
          <div className="member-card-mid"><small>MEMBERSHIP IDENTITY</small><strong>AJSOSA</strong><span>A lifetime of belonging.</span></div>
          <div className="member-card-bottom"><span>YOUR NAME HERE<br /><b>GRADUATING SET</b></span><span className="member-card-number">0000 0000</span></div>
        </div>
        <div className="card-orbit card-orbit-a" /><div className="card-orbit card-orbit-b" /><AmbientSculpture />
        <span className="card-float-note"><ShieldCheck size={15} /> VERIFIABLE MEMBERSHIP</span>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand-col"><Link href="/" className="brand brand-footer"><span className="brand-mark"><span>A</span><i /></span><span className="brand-word">AJSOSA<small>ALUMNI ASSOCIATION</small></span></Link><p>A shared history. A stronger community. A future we build together.</p><span className="footer-origin">ROOTED IN KAFANCHAN · CONNECTED EVERYWHERE</span></div>
        <div className="footer-links"><div><small>EXPLORE</small><Link href="/about">Our story</Link><Link href="/community">Community</Link><Link href="/news">News and notices</Link><Link href="/events">Events</Link></div><div><small>MEMBERS</small><Link href="/register">Become a member</Link><Link href="/login">Member sign in</Link><Link href="/verify">Verify a credential</Link><Link href="/contact">Contact the association</Link></div><div><small>THE ASSOCIATION</small><Link href="/governance">Leadership</Link><Link href="/projects">Our work</Link><Link href="/welfare">Welfare</Link><Link href="/privacy">Privacy</Link></div></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} AJSOSA. ALL RIGHTS RESERVED.</span><span>BUILT FOR THE COMMUNITY, WITH CARE.</span><Link href="#top">BACK TO TOP ↑</Link></div>
    </footer>
  );
}

export default function HomePage() {
  return (
    <main id="top">
      <Navigation />
      <Hero />
      <Story />
      <Pillars />
      <Community />
      <Events />
      <Membership />
      <Footer />
    </main>
  );
}