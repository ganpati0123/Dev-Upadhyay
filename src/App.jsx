import { Canvas, useThree, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useRef, useEffect, useState, Suspense, useCallback, Component } from 'react'
import * as THREE from 'three'

// Kick off GLB fetch immediately — before any component mounts
useGLTF.preload('/futuristic_low-poly_city.glb')

class CanvasErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { if (this.props.onFail) this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

// ─── Waypoints ─────────────────────────────────────────────────────────────
const WP_NAMES = [
  'Object_7',
  'Object_622',
  'Object_1099',
  'Object_1033',
  'Object_1108',
  'Object_628',
  'Object_13',
  'Object_619',
  'Object_1063',
  'Object_1015',
  'Object_1069',
  'Object_1084',
]
const ROAD_YAWS = [
  -Math.PI/2, -Math.PI/2, 0, -Math.PI/2, -Math.PI/2,
  Math.PI, Math.PI, Math.PI/2, Math.PI/2,
  0, 0, 0,
]

// Nav sections → waypoint index  (guide order: 1=home, 2=about, 3=education,
//  4=experience, 5=skills, 6=projects1, 7=projects2, 8=projects3, 9=nasa,
//  10=leadership, 11=achievements, 12=contact)
const NAV_WP = { home:0, about:1, skills:4, projects:5, nasa:8, contact:11 }

// Section panels shown at these waypoint indices
const SECTION_AT = {
  1:  'about',        // WP 2  — Mission Briefing
  2:  'education',    // WP 3  — Academy Log
  3:  'experience',   // WP 4  — Mission Control
  4:  'skills',       // WP 5  — Tech Arsenal
  5:  'projects1',    // WP 6  — Project Lab α
  6:  'projects2',    // WP 7  — Project Lab β
  7:  'projects3',    // WP 8  — Project Lab γ
  8:  'nasa',         // WP 9  — Deep Space Observatory
  9:  'leadership',   // WP 10 — Command Bridge
  10: 'achievements', // WP 11 — Trophy Hall
  11: 'contact',      // WP 12 — Return Beacon
}

// How many scrolls to fill before advancing
const SCROLL_THRESHOLD = 3

// ─── Portfolio owner info ─────────────────────────────────────────────────
const OWNER = {
  name:   'GANPATI RAJ',
  role1:  'DATA SCIENTIST',
  role2:  'FULL STACK DEV',
  tag:    '2ND YEAR B.TECH EE — HIT HALDIA',
  email:  'ganpatirajt4x@gmail.com',
  phone:  '+91 9507542854',
  github: 'github.com/ganpati0123',
  club:   'taruguardians.club',
}

function useWindowWidth() {
  const [w, setW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024)
  useEffect(() => {
    const h = () => setW(window.innerWidth)
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])
  return w
}

// useCountdown removed — no longer used

// ─── Spline helpers ─────────────────────────────────────────────────────────
function catmullRomPoint(t, wps) {
  const n=wps.length, maxT=n-1
  const c=Math.max(0,Math.min(t,maxT))
  const seg=Math.min(Math.floor(c),maxT-1), f=c-seg
  const p0=wps[Math.max(seg-1,0)].pos, p1=wps[seg].pos
  const p2=wps[Math.min(seg+1,maxT)].pos, p3=wps[Math.min(seg+2,maxT)].pos
  const t2=f*f, t3=t2*f
  return new THREE.Vector3(
    .5*((2*p1.x)+(-p0.x+p2.x)*f+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
    .5*((2*p1.y)+(-p0.y+p2.y)*f+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3),
    .5*((2*p1.z)+(-p0.z+p2.z)*f+(2*p0.z-5*p1.z+4*p2.z-p3.z)*t2+(-p0.z+3*p1.z-3*p2.z+p3.z)*t3),
  )
}
function lerpAngle(a,b,t){let d=((b-a)%(Math.PI*2)+Math.PI*3)%(Math.PI*2)-Math.PI;return a+d*t}
function catmullRomYaw(t,wps){
  const n=wps.length,maxT=n-1,c=Math.max(0,Math.min(t,maxT))
  const seg=Math.min(Math.floor(c),maxT-1),f=c-seg
  const y0=wps[Math.max(seg-1,0)].yaw,y1=wps[seg].yaw
  const y2=wps[Math.min(seg+1,maxT)].yaw,y3=wps[Math.min(seg+2,maxT)].yaw
  const d01=lerpAngle(0,y1-y0,1),d12=lerpAngle(0,y2-y1,1),d23=lerpAngle(0,y3-y2,1)
  const m1=.5*(d01+d12),m2=.5*(d12+d23),t2=f*f,t3=t2*f
  return y1+m1*f+(-3*d12+2*m1+m2)*t2+(2*d12-m1-m2)*t3
}

// ─── Switch to 2D Button (disabled) ─────────────────────────────────────────
function Switch2DBar() {
  return null
}

// ─── Loading Screen ─────────────────────────────────────────────────────────
function LoadingScreen({ fading }) {
  const [progress, setProgress] = useState(0)
  const [phase, setPhase] = useState(0)
  const PHASES = ['INITIALIZING SYSTEMS...','LOADING 3D CITY...','CALIBRATING WAYPOINTS...','LAUNCHING PORTFOLIO...']

  useEffect(() => {
    let p = 0
    const id = setInterval(() => {
      p += Math.random() * 5 + 1.5
      if (p >= 99) { p = 99; clearInterval(id) }
      setProgress(p)
      setPhase(Math.min(3, Math.floor(p / 25)))
    }, 100)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{
      position:'fixed', inset:0, zIndex:999,
      background:'#030a12',
      display:'flex', flexDirection:'column',
      alignItems:'center', justifyContent:'center',
      fontFamily:"'Orbitron',sans-serif",
      opacity: fading ? 0 : 1,
      transition: fading ? 'opacity 0.9s ease' : 'none',
      pointerEvents: fading ? 'none' : 'auto',
      overflow:'hidden',
    }}>
      {/* Grid background */}
      <div style={{ position:'absolute',inset:0, backgroundImage:'linear-gradient(rgba(0,245,255,0.03) 1px,transparent 1px),linear-gradient(90deg,rgba(0,245,255,0.03) 1px,transparent 1px)', backgroundSize:'40px 40px', animation:'gridPulse 4s ease-in-out infinite', pointerEvents:'none' }}/>
      {/* Scan line */}
      <div style={{ position:'absolute',top:0,left:0,right:0,height:'2px', background:'linear-gradient(90deg,transparent,rgba(0,245,255,0.65),transparent)', animation:'scanLine 2.5s linear infinite', zIndex:1, pointerEvents:'none' }}/>
      {/* Corner accents */}
      <div style={{ position:'absolute',top:'20px',left:'20px', width:'20px',height:'20px', borderTop:'1px solid rgba(0,245,255,0.5)', borderLeft:'1px solid rgba(0,245,255,0.5)' }}/>
      <div style={{ position:'absolute',top:'20px',right:'20px', width:'20px',height:'20px', borderTop:'1px solid rgba(0,245,255,0.5)', borderRight:'1px solid rgba(0,245,255,0.5)' }}/>
      <div style={{ position:'absolute',bottom:'20px',left:'20px', width:'20px',height:'20px', borderBottom:'1px solid rgba(0,245,255,0.5)', borderLeft:'1px solid rgba(0,245,255,0.5)' }}/>
      <div style={{ position:'absolute',bottom:'20px',right:'20px', width:'20px',height:'20px', borderBottom:'1px solid rgba(0,245,255,0.5)', borderRight:'1px solid rgba(0,245,255,0.5)' }}/>

      {/* Photo circle */}
      <div style={{ position:'relative', width:'120px', height:'120px', marginBottom:'28px', flexShrink:0 }}>
        {/* rotating rainbow ring */}
        <div style={{ position:'absolute', inset:'-4px', borderRadius:'50%', background:'conic-gradient(#00f5ff, #ff0080, #ffd700, #00f5ff)', animation:'siOrbit 4s linear infinite', zIndex:0 }}/>
        {/* dark gap ring */}
        <div style={{ position:'absolute', inset:'-1px', borderRadius:'50%', background:'#030a12', zIndex:1 }}/>
        {/* outer pulse glow */}
        <div style={{ position:'absolute', inset:'-12px', borderRadius:'50%', border:'1px solid rgba(0,245,255,0.12)', animation:'siOrbitReverse 8s linear infinite', zIndex:0 }}/>
        {/* photo */}
        <img
          src='/ganpati_photo.png'
          alt='Ganpati Raj'
          style={{
            position:'absolute', inset:'3px', borderRadius:'50%',
            width:'calc(100% - 6px)', height:'calc(100% - 6px)',
            objectFit:'cover', objectPosition:'center top',
            zIndex:2,
            boxShadow:'0 0 32px rgba(0,245,255,0.3)',
          }}
        />
        {/* subtle scan overlay */}
        <div style={{ position:'absolute', inset:'3px', borderRadius:'50%', background:'linear-gradient(180deg,transparent 55%,rgba(0,245,255,0.07) 100%)', zIndex:3, pointerEvents:'none' }}/>
      </div>

      {/* Name */}
      <div style={{ fontSize:'clamp(2rem,5vw,3.5rem)',fontWeight:900, color:'#fff',letterSpacing:'0.1em', textShadow:'0 0 48px rgba(255,255,255,0.15)', marginBottom:'8px', animation:'titleFlicker 5s ease-in-out infinite' }}>GANPATI RAJ</div>

      {/* Role */}
      <div style={{ fontSize:'0.55rem',letterSpacing:'0.32em', background:'linear-gradient(90deg,#00f5ff,#ff0080)', WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent', marginBottom:'52px',fontWeight:700 }}>DATA SCIENTIST · FULL STACK DEV</div>

      {/* Progress bar */}
      <div style={{ width:'min(300px,75vw)',marginBottom:'14px' }}>
        <div style={{ height:'2px',background:'rgba(0,245,255,0.08)',borderRadius:'2px',overflow:'hidden',position:'relative' }}>
          <div style={{ position:'absolute',top:0,left:0,height:'100%', width:`${progress}%`, background:'linear-gradient(90deg,#00f5ff,#BFF9FF)', boxShadow:'0 0 14px rgba(0,245,255,0.9)', transition:'width 0.12s ease', borderRadius:'2px' }}/>
        </div>
      </div>

      {/* Status row */}
      <div style={{ display:'flex',alignItems:'center',gap:'18px' }}>
        <span style={{ color:'rgba(0,245,255,0.5)',fontSize:'0.38rem',letterSpacing:'0.22em', animation:'blinkDot 1.8s ease-in-out infinite' }}>{PHASES[phase]}</span>
        <span style={{ color:'rgba(0,245,255,0.3)',fontSize:'0.38rem',letterSpacing:'0.1em',fontFamily:"'JetBrains Mono',monospace",minWidth:'36px',textAlign:'right' }}>{Math.floor(progress)}%</span>
      </div>
    </div>
  )
}

// ─── Scene ──────────────────────────────────────────────────────────────────
function Scene({ sharedRefs, onReady }) {
  const { camera } = useThree()
  const { scene }  = useGLTF('/futuristic_low-poly_city.glb')
  const wps        = useRef([])
  const initialized= useRef(false)

  useEffect(() => {
    scene.scale.set(5000,5000,5000)
    scene.rotation.y = Math.PI/2
    scene.updateMatrixWorld(true)
    const box0 = new THREE.Box3().setFromObject(scene)
    const center = box0.getCenter(new THREE.Vector3())
    scene.position.set(-center.x,-box0.min.y,-center.z)
    scene.updateMatrixWorld(true)
    scene.matrixAutoUpdate = false
    const box  = new THREE.Box3().setFromObject(scene)
    const size = box.getSize(new THREE.Vector3())
    const eyeH = Math.max(size.x,size.y,size.z)*0.030
    sharedRefs.eyeH.current = eyeH
    const found = {}
    scene.traverse(child => {
      WP_NAMES.forEach(n => {
        if (!found[n] && child.name?.startsWith(n)) {
          const v = new THREE.Vector3()
          child.getWorldPosition(v)
          found[n] = v
        }
      })
    })
    const pts = WP_NAMES.map(n => found[n]).filter(Boolean)
    if (pts.length < 2) return
    const groundY = box.min.y + eyeH
    const built = pts.map((worldPos,i) => {
      const next=pts[i+1], prev=pts[i-1]
      let fwd=new THREE.Vector3(0,0,1)
      if (next){fwd.subVectors(next,worldPos);fwd.y=0;fwd.normalize()}
      else if(prev){fwd.subVectors(worldPos,prev);fwd.y=0;fwd.normalize()}
      const pos=worldPos.clone(); pos.y=groundY
      return {pos,fwd:fwd.clone(),yaw:Math.atan2(-fwd.x,-fwd.z)}
    })
    built.forEach((wp,i)=>{if(i<ROAD_YAWS.length) wp.yaw=ROAD_YAWS[i]})
    wps.current = built
    sharedRefs.wpsRef.current = built
    sharedRefs.yaw.current = ROAD_YAWS[0]
    sharedRefs.pitch.current = -0.04
    camera.position.copy(built[0].pos)
    camera.rotation.order='YXZ'
    camera.rotation.y=sharedRefs.yaw.current
    camera.rotation.x=sharedRefs.pitch.current
    camera.rotation.z=0
    sharedRefs.pathT.current=0
    sharedRefs.targetT.current=-1
    sharedRefs.autoYaw.current=false
    initialized.current=true
    onReady(built.length)
  },[scene])

  useFrame((_,dt)=>{
    if(!initialized.current||wps.current.length<2) return
    dt=Math.min(dt,0.05)
    const maxT=wps.current.length-1
    if(sharedRefs.targetT.current>=0){
      const diff=sharedRefs.targetT.current-sharedRefs.pathT.current
      sharedRefs.pathT.current+=diff*Math.min(1,2.2*dt)
      sharedRefs.vel.current=0
      const destWpIdx=Math.round(sharedRefs.targetT.current)
      if(destWpIdx>=0 && destWpIdx<ROAD_YAWS.length){
        sharedRefs.yaw.current=lerpAngle(sharedRefs.yaw.current,ROAD_YAWS[destWpIdx],Math.min(1,3.5*dt))
      }
      if(Math.abs(diff)<0.0005){
        sharedRefs.pathT.current=sharedRefs.targetT.current
        sharedRefs.targetT.current=-1
        sharedRefs.autoYaw.current=false
        if(destWpIdx>=0 && destWpIdx<ROAD_YAWS.length)
          sharedRefs.yaw.current=ROAD_YAWS[destWpIdx]
      }
    } else {
      sharedRefs.pathT.current+=sharedRefs.vel.current
      if(sharedRefs.pathT.current<=0){sharedRefs.pathT.current=0;if(sharedRefs.vel.current<0)sharedRefs.vel.current=0}
      if(sharedRefs.pathT.current>=maxT){sharedRefs.pathT.current=maxT;if(sharedRefs.vel.current>0)sharedRefs.vel.current=0}
      sharedRefs.vel.current*=0.93
      if(Math.abs(sharedRefs.vel.current)<0.000006)sharedRefs.vel.current=0
    }
    camera.position.copy(catmullRomPoint(sharedRefs.pathT.current,wps.current))
    const tNow=sharedRefs.pathT.current
    const roundedWp=Math.round(tNow)
    const nearWp=Math.abs(tNow-roundedWp)<0.3 && roundedWp>=0 && roundedWp<ROAD_YAWS.length
    const moving=Math.abs(sharedRefs.vel.current)>0.0003 || sharedRefs.targetT.current>=0
    if(sharedRefs.autoYaw.current && moving){
      const py=catmullRomYaw(tNow,wps.current)
      sharedRefs.yaw.current=lerpAngle(sharedRefs.yaw.current,py,Math.min(1,3*dt))
    }
    if(nearWp && !moving){
      const targetYaw=ROAD_YAWS[roundedWp]
      sharedRefs.yaw.current=lerpAngle(sharedRefs.yaw.current,targetYaw,Math.min(1,5*dt))
    }
    const cp=Math.max(-Math.PI*.44,Math.min(Math.PI*.44,sharedRefs.pitch.current))
    camera.rotation.order='YXZ'
    camera.rotation.y=sharedRefs.yaw.current
    camera.rotation.x=cp
    camera.rotation.z=0
  })

  return <primitive object={scene} />
}

// ─── Neon corner bracket SVG decorations ───────────────────────────────────
function NeonCorners({ color='#00f5ff', size=28, thick=3 }) {
  const s = `${size}px`
  const corner = (rotate) => (
    <div style={{
      position:'absolute', width:s, height:s,
      transform:`rotate(${rotate}deg)`,
      borderTop:`${thick}px solid ${color}`,
      borderLeft:`${thick}px solid ${color}`,
      filter:`drop-shadow(0 0 6px ${color}) drop-shadow(0 0 12px ${color})`,
    }}/>
  )
  return (
    <>
      <div style={{position:'absolute',top:0,left:0}}>{corner(0)}</div>
      <div style={{position:'absolute',top:0,right:0}}>{corner(90)}</div>
      <div style={{position:'absolute',bottom:0,right:0}}>{corner(180)}</div>
      <div style={{position:'absolute',bottom:0,left:0}}>{corner(270)}</div>
    </>
  )
}

// ─── Riviera Navbar ─────────────────────────────────────────────────────────
function Navbar({ activeSection, onNav }) {
  const NAV_ITEMS = [
    { key:'home',     label:'HOME'     },
    { key:'about',    label:'ABOUT'    },
    { key:'skills',   label:'SKILLS'   },
    { key:'projects', label:'PROJECTS' },
    { key:'nasa',     label:'NASA'     },
    { key:'contact',  label:'CONTACT'  },
  ]
  const [menuOpen, setMenuOpen] = useState(false)
  const w = useWindowWidth()
  const isMobile = w <= 500
  const handleNav = (key) => { onNav(key); setMenuOpen(false) }

  return (
    <>
      <nav style={{
        position:'fixed', top:0, left:0, right:0, zIndex:200,
        display:'flex', alignItems:'center', justifyContent:'space-between',
        padding:'0 20px', height:'52px',
        background:'rgba(2,6,16,0.96)',
        borderBottom:'1px solid rgba(0,245,255,0.12)',
        backdropFilter:'blur(14px)',
      }}>
        {/* Logo */}
        <div style={{ display:'flex', alignItems:'center', gap:'10px', cursor:'pointer' }}
          onClick={() => handleNav('home')}>
          <div style={{
            width:'32px', height:'32px', borderRadius:'6px',
            background:'linear-gradient(135deg,rgba(0,245,255,0.15),rgba(0,245,255,0.05))',
            border:'1.5px solid rgba(0,245,255,0.5)',
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow:'0 0 18px rgba(0,245,255,0.2)',
          }}>
            <span style={{ color:'#00f5ff', fontSize:'0.75rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700, letterSpacing:'-0.02em' }}>GR</span>
          </div>
          <span style={{
            color:'#ffffff', fontSize: isMobile ? '0.88rem' : '1rem', fontWeight:700,
            fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em',
            textShadow:'0 0 16px rgba(0,245,255,0.35)',
          }}>GANPATI RAJ</span>
        </div>

        {/* Desktop links */}
        {!isMobile && (
          <div style={{ display:'flex', alignItems:'center', gap:'2px' }}>
            {NAV_ITEMS.map(({ key, label }) => {
              const isActive = activeSection === key || (key==='home' && !activeSection)
              return (
                <button key={key} onClick={() => handleNav(key)} style={{
                  background: isActive ? 'rgba(0,245,255,0.07)' : 'none',
                  border: isActive ? '1px solid rgba(0,245,255,0.4)' : '1px solid transparent',
                  borderRadius:'3px', cursor:'pointer', padding:'5px 14px',
                  color: key==='nasa' ? (isActive?'#ffd700':'rgba(255,215,0,0.6)') : (isActive ? '#00f5ff' : 'rgba(255,255,255,0.5)'),
                  fontSize:'0.72rem', fontFamily:"'Orbitron',sans-serif",
                  letterSpacing:'0.1em', fontWeight: isActive ? 700 : 400,
                  transition:'all 0.2s ease', whiteSpace:'nowrap',
                  textShadow: isActive ? (key==='nasa'?'0 0 12px #ffd70066':'0 0 12px #00f5ff66') : 'none',
                }}
                  onMouseEnter={e=>{ if(!isActive) e.currentTarget.style.color=key==='nasa'?'rgba(255,215,0,0.9)':'rgba(255,255,255,0.85)' }}
                  onMouseLeave={e=>{ if(!isActive) e.currentTarget.style.color=key==='nasa'?'rgba(255,215,0,0.6)':'rgba(255,255,255,0.5)' }}
                >{label}</button>
              )
            })}
          </div>
        )}

        {/* Hire Me button */}
        <button style={{
          background:'linear-gradient(135deg,rgba(0,245,255,0.12),rgba(0,245,255,0.04))',
          border:'1px solid rgba(0,245,255,0.45)',
          borderRadius:'4px', padding:'6px 16px',
          color:'rgba(0,245,255,0.9)', fontSize:'0.65rem',
          fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em', fontWeight:600,
          cursor:'pointer', display:'flex', alignItems:'center', gap:'6px',
          transition:'all 0.2s ease', flexShrink:0,
        }}
          onMouseEnter={e=>{ e.currentTarget.style.background='rgba(0,245,255,0.18)'; e.currentTarget.style.boxShadow='0 0 24px rgba(0,245,255,0.3)' }}
          onMouseLeave={e=>{ e.currentTarget.style.background='linear-gradient(135deg,rgba(0,245,255,0.12),rgba(0,245,255,0.04))'; e.currentTarget.style.boxShadow='none' }}
          onClick={() => handleNav('contact')}
        >
          HIRE ME
          <svg width='8' height='8' viewBox='0 0 10 10' fill='none'>
            <path d='M2 8L8 2M8 2H3M8 2V7' stroke='rgba(0,245,255,0.8)' strokeWidth='1.5' strokeLinecap='round'/>
          </svg>
        </button>

        {/* Mobile hamburger */}
        {isMobile && (
          <button onClick={()=>setMenuOpen(m=>!m)} style={{
            background:'transparent', border:'none', cursor:'pointer',
            padding:'6px 8px', display:'flex', flexDirection:'column',
            gap:'5px', alignItems:'flex-end', flexShrink:0, marginLeft:'8px',
          }}>
            {[1,0.7,menuOpen?0:1].map((ww,i)=>(
              <span key={i} style={{
                display:'block', height:'2px', borderRadius:'2px',
                background:menuOpen?'rgba(0,245,255,0.9)':'rgba(255,255,255,0.7)',
                width:`${ww*18}px`, transition:'all 0.22s ease',
                transform: menuOpen?(i===0?'translateY(7px) rotate(45deg)':i===2?'translateY(-7px) rotate(-45deg)':'scaleX(0)'):'none',
              }}/>
            ))}
          </button>
        )}
      </nav>

      {/* Mobile dropdown */}
      {isMobile && menuOpen && (
        <div style={{
          position:'fixed', top:'52px', left:0, right:0, zIndex:199,
          background:'rgba(2,6,16,0.97)',
          borderBottom:'1px solid rgba(0,245,255,0.15)',
          backdropFilter:'blur(14px)', padding:'8px 0 12px',
          animation:'mobileMenuOpen 0.2s ease',
        }}>
          {NAV_ITEMS.map(({key,label})=>(
            <button key={key} onClick={()=>handleNav(key)} style={{
              display:'block', width:'100%', background:'none', border:'none',
              cursor:'pointer', padding:'10px 20px', textAlign:'left',
              color: key==='nasa' ? 'rgba(255,215,0,0.8)' : (activeSection===key?'#00f5ff':'rgba(255,255,255,0.6)'),
              fontSize:'0.82rem', fontFamily:"'Orbitron',sans-serif",
              letterSpacing:'0.08em', fontWeight:600,
              borderLeft: activeSection===key ? '2px solid #00f5ff' : '2px solid transparent',
              transition:'all 0.15s',
            }}
              onMouseEnter={e=>{e.currentTarget.style.background='rgba(0,245,255,0.06)'}}
              onMouseLeave={e=>{e.currentTarget.style.background='none'}}
            >{label}</button>
          ))}
          <div style={{height:'1px',background:'rgba(0,245,255,0.08)',margin:'8px 20px'}}/>
          <button style={{
            display:'block', margin:'0 16px', width:'calc(100% - 32px)',
            background:'rgba(0,245,255,0.08)', border:'1px solid rgba(0,245,255,0.4)',
            borderRadius:'4px', padding:'9px', color:'rgba(0,245,255,0.9)',
            fontSize:'0.72rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em', cursor:'pointer',
          }} onClick={()=>handleNav('contact')}>⚡ HIRE ME</button>
        </div>
      )}
    </nav>

    {/* Mobile dropdown */}
    {isMobile && menuOpen && (
      <div style={{
        position:'fixed', top:'52px', left:0, right:0, zIndex:199,
        background:'rgba(8,4,4,0.97)',
        borderBottom:'1px solid rgba(180,20,20,0.3)',
        backdropFilter:'blur(12px)',
        padding:'8px 0 12px',
        animation:'mobileMenuOpen 0.2s ease',
      }}>
        {links.map(link=>(
          <button key={link} onClick={()=>handleNav(link.toLowerCase())} style={{
            display:'block',width:'100%',
            background:'none',border:'none',cursor:'pointer',
            padding:'10px 20px',textAlign:'left',
            color:activeSection===link.toLowerCase()?'#ffffff':'rgba(255,255,255,0.6)',
            fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif",
            letterSpacing:'0.06em',fontWeight:600,
            borderLeft:activeSection===link.toLowerCase()?'2px solid #cc1a1a':'2px solid transparent',
            transition:'all 0.15s',
          }}
            onMouseEnter={e=>{e.currentTarget.style.color='#fff';e.currentTarget.style.background='rgba(200,20,20,0.08)'}}
            onMouseLeave={e=>{e.currentTarget.style.color=activeSection===link.toLowerCase()?'#fff':'rgba(255,255,255,0.6)';e.currentTarget.style.background='none'}}
          >{link}</button>
        ))}
        <div style={{height:'1px',background:'rgba(255,255,255,0.06)',margin:'8px 20px'}}/>
        <button style={{
          display:'block',margin:'0 16px',width:'calc(100% - 32px)',
          background:'linear-gradient(135deg,rgba(200,40,40,0.15),rgba(200,40,40,0.05))',
          border:'1px solid rgba(200,40,40,0.45)',borderRadius:'4px',
          padding:'9px',color:'rgba(255,255,255,0.8)',fontSize:'0.78rem',
          fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em',cursor:'pointer',
        }} onClick={()=>handleNav('schedule')}>⚡ ENTER GAMES</button>
      </div>
    )}
  </>
  )
}

// ─── Countdown Box ──────────────────────────────────────────────────────────
function CountdownBox({ time, isMobile }) {
  const pad = n => String(n).padStart(2,'0')
  return (
    <div style={{
      border:'1.5px solid rgba(0,245,255,0.35)',
      borderRadius:'10px',
      background:'linear-gradient(160deg,rgba(0,10,20,0.9),rgba(0,20,30,0.85))',
      padding: isMobile ? '6px 8px' : '18px 22px',
      backdropFilter:'blur(8px)',
      position:'relative',
      boxShadow:'0 0 30px rgba(0,245,255,0.1), inset 0 0 30px rgba(0,0,0,0.5)',
      minWidth: isMobile ? 'auto' : '300px',
      width: isMobile ? '100%' : 'auto',
    }}>
      <NeonCorners color='#00f5ff' size={16} thick={2}/>
      <div style={{
        display:'flex', alignItems:'center', justifyContent:'space-between',
        marginBottom:'4px',
      }}>
        <span style={{color:'rgba(0,245,255,0.6)',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.2em'}}></span>
        <span style={{color:'#00ff88',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em',
          textShadow:'0 0 8px #00ff88', animation:'blinkDot 1.2s ease-in-out infinite'}}></span>
      </div>
      <div style={{height:'1px',background:'rgba(0,245,255,0.15)',margin: isMobile ? '5px 0 8px' : '8px 0 14px'}}/>
      <div style={{textAlign:'center',marginBottom: isMobile ? '4px' : '8px'}}>
        <span style={{
          color:'#ffee00', fontSize: isMobile ? '1rem' : '2.6rem', fontWeight:900,
          fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em',
          textShadow:'0 0 24px rgba(255,238,0,0.7)',
        }}>
        </span>
      </div>
      <div style={{display:'flex',justifyContent:'center',gap: isMobile ? '20px' : '38px',marginBottom: isMobile ? '8px' : '14px'}}>
        {['','',''].map((l,i)=>(
          <span key={i} style={{color:'rgba(255,255,255,0.45)',fontSize:'0.45rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em'}}>{l}</span>
        ))}
      </div>
      <div style={{display:'flex',justifyContent:'space-between',marginTop:'4px'}}>
        <div>
          <div style={{color:'rgba(0,245,255,0.45)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.14em',marginBottom:'2px'}}></div>
          <div style={{color:'rgba(255,255,255,0.8)',fontSize:'0.6rem',fontFamily:"'Orbitron',sans-serif",fontWeight:600}}></div>
        </div>
        <div style={{textAlign:'right'}}>
          <div style={{color:'rgba(0,245,255,0.45)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.14em',marginBottom:'2px'}}></div>
          <div style={{color:'rgba(255,255,255,0.8)',fontSize:'0.6rem',fontFamily:"'Orbitron',sans-serif",fontWeight:600}}></div>
        </div>
      </div>
      <div style={{display:'flex',gap:'8px',marginTop:'12px'}}>
        {['',''].map((t,i)=>(
          <div key={i} style={{
            flex:1, textAlign:'center',
            border:`1px solid ${i===0?'rgba(0,245,255,0.4)':'rgba(255,0,128,0.4)'}`,
            borderRadius:'4px', padding:'4px',
            color: i===0?'rgba(0,245,255,0.8)':'rgba(255,0,128,0.8)',
            fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em',
          }}>{t}</div>
        ))}
      </div>
    </div>
  )
}

// ─── HOME Panel (shown at waypoint 0) ───────────────────────────────────────
function HomePanel({ visible, onEnter, onJumpToNasa }) {
  const w = useWindowWidth()
  const isMobile = w <= 500
  const STATS = [['7+','PROJECTS'],['2000+','COMMUNITY'],['NASA','PROGRAM']]

  if (isMobile) return (
    <div style={{
      position:'fixed', bottom:0, left:0, right:0, zIndex:100,
      pointerEvents: visible ? 'auto' : 'none',
      transition:'opacity 0.6s ease', opacity: visible ? 1 : 0,
      display:'flex', flexDirection:'column',
      padding:'14px 14px env(safe-area-inset-bottom, 12px)',
      background:'linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(2,6,16,0.96) 30%)',
      transform:'translateZ(0)', WebkitTransform:'translateZ(0)', willChange:'transform',
    }}>
      <div style={{ color:'rgba(0,245,255,0.55)', fontSize:'0.36rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.28em', marginBottom:'5px', textAlign:'center' }}>
        2ND YEAR B.TECH EE — HIT HALDIA
      </div>
      <div style={{ fontFamily:"'Orbitron',sans-serif", fontWeight:900, fontSize:'1.5rem', lineHeight:1.0, color:'#ffffff', letterSpacing:'0.06em', textAlign:'center', textShadow:'0 0 28px rgba(0,245,255,0.25)', animation:'titleFlicker 6s ease-in-out infinite', marginBottom:'2px' }}>
        GANPATI RAJ
      </div>
      <div style={{ color:'rgba(191,249,255,0.88)', fontSize:'0.55rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:700, textAlign:'center', letterSpacing:'0.04em', marginBottom:'8px' }}>
        7 Projects Shipped · 2000+ Community Built · NASA Research Contributor
      </div>
      <div style={{ display:'flex', gap:'8px', marginBottom:'10px' }}>
        <button onClick={onEnter} style={{ flex:1, background:'linear-gradient(135deg,rgba(0,245,255,0.2),rgba(0,245,255,0.08))', border:'1.5px solid rgba(0,245,255,0.55)', borderRadius:'5px', padding:'7px 0', color:'#00f5ff', fontSize:'0.42rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em', fontWeight:700, cursor:'pointer', boxShadow:'0 0 18px rgba(0,245,255,0.25)' }}>
          ▶ EXPLORE
        </button>
        <a href={`mailto:${OWNER.email}`} style={{ flex:1, background:'transparent', border:'1.5px solid rgba(255,0,128,0.4)', borderRadius:'5px', padding:'7px 0', color:'rgba(255,0,128,0.85)', fontSize:'0.42rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em', cursor:'pointer', textDecoration:'none', display:'flex', alignItems:'center', justifyContent:'center' }}>
          ✉ HIRE ME
        </a>
      </div>
      {/* Jump to Highlights badge — mobile */}
      {onJumpToNasa && (
        <div style={{ textAlign:'center', marginBottom:'8px' }}>
          <button onClick={onJumpToNasa} style={{ background:'linear-gradient(135deg,rgba(191,249,255,0.12),rgba(191,249,255,0.04))', border:'1px solid rgba(191,249,255,0.45)', borderRadius:'20px', padding:'5px 14px', color:'#BFF9FF', fontSize:'0.36rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.14em', fontWeight:600, cursor:'pointer', display:'inline-flex', alignItems:'center', gap:'6px', boxShadow:'0 0 16px rgba(191,249,255,0.18)', animation:'blinkDot 2.5s ease-in-out infinite' }}>
            🛸 Jump to NASA Highlight <span style={{ fontSize:'0.3rem', opacity:0.7 }}>→ WP 9</span>
          </button>
        </div>
      )}
      <div style={{ display:'flex', justifyContent:'center', gap:'22px' }}>
        {STATS.map(([val,lbl],i)=>(
          <div key={i} style={{ textAlign:'center' }}>
            <div style={{ color: i===2?'#ffd700':'#00f5ff', fontSize:'0.8rem', fontWeight:800, fontFamily:"'Orbitron',sans-serif", textShadow: i===2?'0 0 12px #ffd70066':'0 0 12px #00f5ff66' }}>{val}</div>
            <div style={{ color:'rgba(255,255,255,0.3)', fontSize:'0.3rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em' }}>{lbl}</div>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div style={{
      position:'fixed', bottom:0, left:0, right:0, zIndex:100,
      pointerEvents: visible ? 'auto' : 'none',
      transition:'opacity 0.6s ease', opacity: visible ? 1 : 0,
      display:'flex', alignItems:'flex-end',
      padding:'20px 50px 36px',
      background: visible ? 'linear-gradient(0deg,rgba(2,6,16,0.92) 0%,rgba(2,6,16,0.55) 55%,transparent 100%)' : 'transparent',
      transform:'translateZ(0)', WebkitTransform:'translateZ(0)', willChange:'transform',
    }}>
      <div style={{ flex:1, maxWidth:'560px' }}>
        {/* Tag line */}
        <div style={{ color:'rgba(0,245,255,0.65)', fontSize:'0.6rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.34em', marginBottom:'16px', display:'flex', alignItems:'center', gap:'10px' }}>
          <span style={{ display:'inline-block', width:'38px', height:'1px', background:'rgba(0,245,255,0.4)' }}/>
          2ND YEAR B.TECH EE — HIT HALDIA
          <span style={{ display:'inline-block', width:'38px', height:'1px', background:'rgba(0,245,255,0.4)' }}/>
        </div>

        {/* Name */}
        <div style={{ fontFamily:"'Orbitron',sans-serif", fontWeight:900, fontSize:'clamp(2.8rem,5.5vw,5.2rem)', lineHeight:1.0, color:'#ffffff', letterSpacing:'0.05em', textShadow:'0 0 48px rgba(0,245,255,0.18)', marginBottom:'4px', animation:'titleFlicker 6s ease-in-out infinite' }}>
          GANPATI RAJ
        </div>

        {/* Role */}
        <div style={{ fontFamily:"'Orbitron',sans-serif", fontWeight:900, fontSize:'clamp(1.1rem,2.2vw,1.9rem)', lineHeight:1.1, background:'linear-gradient(90deg,#00f5ff,#ff0080,#ffd700)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent', letterSpacing:'0.06em', marginBottom:'20px', filter:'drop-shadow(0 0 22px #00f5ff55)' }}>
          DATA SCIENTIST / FULL STACK DEV
        </div>

        {/* Stat-hook line */}
        <div style={{ color:'rgba(191,249,255,0.9)', fontSize:'0.72rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:700, letterSpacing:'0.10em', marginBottom:'14px', textShadow:'0 0 14px #00f5ff55' }}>
          7 Projects Shipped · 2000+ Community Built · NASA Research Contributor
        </div>

        {/* Bio */}
        <p style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.88rem', lineHeight:1.8, maxWidth:'440px', marginBottom:'32px', fontFamily:"'Rajdhani',sans-serif" }}>
          A cross-domain builder — Data Science, full-stack web, and mobile apps, end to end.
          Ships instead of just studying: 6 production-level apps live, a 2000+ member community built from scratch, and active research with NASA's AI/ML Analysis Working Group.
        </p>

        {/* CTAs */}
        <div style={{ display:'flex', gap:'14px', flexWrap:'wrap', marginBottom:'42px' }}>
          <button onClick={onEnter} style={{ background:'linear-gradient(135deg,rgba(0,245,255,0.18),rgba(0,245,255,0.06))', border:'1.5px solid rgba(0,245,255,0.6)', borderRadius:'6px', padding:'13px 30px', color:'#00f5ff', fontSize:'0.68rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', fontWeight:700, cursor:'pointer', boxShadow:'0 0 28px rgba(0,245,255,0.25)', display:'flex', alignItems:'center', gap:'8px', transition:'all 0.25s ease' }}
            onMouseEnter={e=>{ e.currentTarget.style.boxShadow='0 0 48px rgba(0,245,255,0.5)'; e.currentTarget.style.background='rgba(0,245,255,0.22)' }}
            onMouseLeave={e=>{ e.currentTarget.style.boxShadow='0 0 28px rgba(0,245,255,0.25)'; e.currentTarget.style.background='linear-gradient(135deg,rgba(0,245,255,0.18),rgba(0,245,255,0.06))' }}
          >▶ EXPLORE PORTFOLIO</button>
          <a href={`mailto:${OWNER.email}`} style={{ background:'transparent', border:'1.5px solid rgba(255,0,128,0.45)', borderRadius:'6px', padding:'13px 28px', color:'rgba(255,0,128,0.85)', fontSize:'0.68rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', cursor:'pointer', transition:'all 0.25s ease', textDecoration:'none', display:'flex', alignItems:'center' }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor='rgba(255,0,128,0.9)'; e.currentTarget.style.color='#ff0080'; e.currentTarget.style.boxShadow='0 0 24px rgba(255,0,128,0.3)' }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor='rgba(255,0,128,0.45)'; e.currentTarget.style.color='rgba(255,0,128,0.85)'; e.currentTarget.style.boxShadow='none' }}
          >✉ HIRE ME</a>
        </div>

        {/* Jump to Highlights badge — desktop */}
        {onJumpToNasa && (
          <div style={{ marginTop:'12px' }}>
            <button onClick={onJumpToNasa} style={{ background:'linear-gradient(135deg,rgba(191,249,255,0.12),rgba(191,249,255,0.04))', border:'1px solid rgba(191,249,255,0.45)', borderRadius:'20px', padding:'6px 18px', color:'#BFF9FF', fontSize:'0.58rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.14em', fontWeight:600, cursor:'pointer', display:'inline-flex', alignItems:'center', gap:'7px', boxShadow:'0 0 16px rgba(191,249,255,0.18)', transition:'all 0.25s ease', animation:'blinkDot 2.5s ease-in-out infinite' }}
              onMouseEnter={e=>{ e.currentTarget.style.boxShadow='0 0 30px rgba(191,249,255,0.45)'; e.currentTarget.style.background='rgba(191,249,255,0.18)' }}
              onMouseLeave={e=>{ e.currentTarget.style.boxShadow='0 0 16px rgba(191,249,255,0.18)'; e.currentTarget.style.background='linear-gradient(135deg,rgba(191,249,255,0.12),rgba(191,249,255,0.04))' }}
            >
              🛸 Jump to NASA Highlight
              <span style={{ fontSize:'0.5rem', opacity:0.7 }}>→ WP 9</span>
            </button>
          </div>
        )}

        {/* Stats */}
        <div style={{ display:'flex', gap:'40px' }}>
          {STATS.map(([val,lbl],i)=>(
            <div key={i}>
              <div style={{ color: i===2?'#ffd700':'#ffffff', fontSize:'1.8rem', fontWeight:900, fontFamily:"'Orbitron',sans-serif", textShadow: i===2?'0 0 22px rgba(255,215,0,0.4)':'0 0 22px rgba(255,255,255,0.25)' }}>{val}</div>
              <div style={{ color:'rgba(255,255,255,0.32)', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', marginTop:'2px' }}>{lbl}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Right: social links */}
      <div style={{ display:'flex', flexDirection:'column', gap:'10px', alignItems:'flex-end', marginLeft:'auto', paddingBottom:'8px' }}>
        {[
          { label:'GITHUB', href:`https://${OWNER.github}`, color:'#00f5ff' },
          { label:'EMAIL', href:`mailto:${OWNER.email}`, color:'#ff0080' },
          { label:'COMMUNITY', href:`https://${OWNER.club}`, color:'#ffd700' },
        ].map(({label,href,color},i)=>(
          <a key={i} href={href} target='_blank' rel='noreferrer' style={{
            color: `${color}99`, fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif",
            letterSpacing:'0.14em', textDecoration:'none', display:'flex', alignItems:'center',
            gap:'6px', transition:'all 0.2s',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.color=color; e.currentTarget.style.textShadow=`0 0 12px ${color}88` }}
            onMouseLeave={e=>{ e.currentTarget.style.color=`${color}99`; e.currentTarget.style.textShadow='none' }}
          >
            ◈ {label}
            <span style={{ display:'inline-block', width:'20px', height:'1px', background:`${color}66` }}/>
          </a>
        ))}
      </div>
    </div>
  )
}

// ─── Scroll-to-move indicator ────────────────────────────────────────────────
function ScrollIndicator({ visible, sharedRefs }) {
  const [hoverTop, setHoverTop] = useState(false)
  const [hoverBot, setHoverBot] = useState(false)
  const [ripple,   setRipple]   = useState(null) // 'top' | 'bot' | null
  const [wheelDir, setWheelDir] = useState(0)    // 1=fwd, -1=bck, 0=idle

  const navigate = (dir) => {
    if (!sharedRefs) return
    sharedRefs.vel.current += dir * 0.0018
    sharedRefs.targetT.current = -1
    sharedRefs.autoYaw.current = true
    setWheelDir(dir)
    setTimeout(() => setWheelDir(0), 600)
  }

  const handleClick = (dir) => {
    navigate(dir)
    setRipple(dir === 1 ? 'top' : 'bot')
    setTimeout(() => setRipple(null), 500)
  }

  const cyan  = (a) => `rgba(0,245,255,${a})`
  const pink  = (a) => `rgba(255,0,128,${a})`

  return (
    <div style={{
      position:'fixed', bottom:'28px', left:'50%',
      transform:'translateX(-50%)',
      zIndex:150,
      display:'flex', flexDirection:'column', alignItems:'center', gap:'0px',
      opacity: visible ? 1 : 0,
      transition:'opacity 0.6s ease',
    }}>

      {/* ── UP chevrons — click = forward ── */}
      <div
        onClick={() => handleClick(1)}
        onMouseEnter={() => setHoverTop(true)}
        onMouseLeave={() => setHoverTop(false)}
        style={{
          display:'flex', flexDirection:'column', alignItems:'center', gap:'1px',
          cursor:'pointer', padding:'6px 14px',
          position:'relative',
        }}
      >
        {[0,1,2].map(i => (
          <div key={i} style={{
            width: hoverTop ? '17px' : '13px',
            height: hoverTop ? '17px' : '13px',
            borderRight: `${hoverTop?2.2:1.6}px solid ${cyan(hoverTop ? 0.95 : 0.2 + i*0.25)}`,
            borderTop:   `${hoverTop?2.2:1.6}px solid ${cyan(hoverTop ? 0.95 : 0.2 + i*0.25)}`,
            transform:'rotate(-45deg)',
            marginBottom:'-5px',
            animation:'siChevronUp 1.8s ease-in-out infinite',
            animationDelay:`${i * 0.15}s`,
            filter:`drop-shadow(0 0 ${hoverTop ? 8 : 3+i*2}px ${cyan(hoverTop ? 0.9 : 0.3+i*0.2)})`,
            transition:'all 0.2s ease',
          }}/>
        ))}
        {/* hover label */}
        {hoverTop && (
          <div style={{
            position:'absolute', top:'-18px',
            fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif",
            letterSpacing:'0.2em', color:cyan(0.85),
            textShadow:`0 0 8px ${cyan(0.6)}`,
            whiteSpace:'nowrap', pointerEvents:'none',
            animation:'siReveal 0.2s ease forwards',
          }}>FORWARD</div>
        )}
        {/* click ripple */}
        {ripple==='top' && (
          <div style={{
            position:'absolute', inset:0, borderRadius:'50%',
            border:`1.5px solid ${cyan(0.9)}`,
            animation:'siRipple 0.5s ease-out forwards',
            pointerEvents:'none',
          }}/>
        )}
      </div>

      {/* ── ORBIT + MOUSE core ── */}
      <div style={{
        position:'relative', width:'88px', height:'88px',
        display:'flex', alignItems:'center', justifyContent:'center',
        margin:'2px 0',
        pointerEvents:'none',
      }}>
        {/* Outer orbit ring cyan */}
        <div style={{
          position:'absolute', width:'84px', height:'84px', borderRadius:'50%',
          border:'1px solid transparent',
          borderTop:`1.8px solid ${cyan(0.85)}`,
          borderRight:`1.8px solid ${pink(0.55)}`,
          animation:'siOrbit 2.4s linear infinite',
          filter:`drop-shadow(0 0 6px ${cyan(0.5)})`,
        }}/>
        {/* Inner counter-orbit pink */}
        <div style={{
          position:'absolute', width:'68px', height:'68px', borderRadius:'50%',
          border:'1px solid transparent',
          borderBottom:`1.2px solid ${cyan(0.45)}`,
          borderLeft:`1.2px solid ${pink(0.35)}`,
          animation:'siOrbitReverse 3.2s linear infinite',
        }}/>
        {/* Pulsing radial glow */}
        <div style={{
          position:'absolute', width:'54px', height:'54px', borderRadius:'50%',
          background:`radial-gradient(circle, ${cyan(0.1)} 0%, transparent 70%)`,
          animation:'siPulseGlow 2s ease-in-out infinite',
        }}/>

        {/* MOUSE SVG */}
        <svg width='30' height='46' viewBox='0 0 30 46' fill='none' style={{
          position:'relative', zIndex:2,
          filter:`drop-shadow(0 0 8px ${cyan(0.75)}) drop-shadow(0 0 22px ${cyan(0.3)})`,
        }}>
          {/* Glow halo body */}
          <rect x='2' y='2' width='26' height='38' rx='13' stroke={cyan(0.12)} strokeWidth='5'/>
          {/* Main body gradient border */}
          <rect x='2' y='2' width='26' height='38' rx='13' stroke='url(#siMG)' strokeWidth='1.8'/>
          {/* Body fill */}
          <rect x='3.5' y='3.5' width='23' height='35' rx='11.5' fill={cyan(0.04)}/>
          {/* Divider line top */}
          <line x1='15' y1='2' x2='15' y2='16' stroke={cyan(0.28)} strokeWidth='1'/>
          {/* Scroll wheel — animates based on wheelDir */}
          <rect x='12' y='7' width='6' height='11' rx='3' fill='url(#siWG)'
            style={{
              animation: wheelDir===1 ? 'siWheelFwd 0.5s ease forwards'
                       : wheelDir===-1 ? 'siWheelBck 0.5s ease forwards'
                       : 'siWheelDrop 1.6s ease-in-out infinite',
            }}
          />
          {/* Left click zone highlight (top half) */}
          <rect x='3.5' y='3.5' width='10.5' height='17' rx='9' fill={hoverTop ? cyan(0.12) : 'transparent'}
            style={{transition:'fill 0.2s'}}/>
          {/* Right click zone highlight (bottom half - reversed for back) */}
          <rect x='3.5' y='21' width='23' height='17' rx='9' fill={hoverBot ? pink(0.1) : 'transparent'}
            style={{transition:'fill 0.2s'}}/>
          {/* Bottom indicator pulse dot */}
          <circle cx='15' cy='35' r='2.2' fill={cyan(0.35)} style={{animation:'siDotBlink 2s ease-in-out infinite'}}/>
          {/* Scan line */}
          <rect x='3.5' y='22' width='23' height='1.5' rx='0.75' fill={cyan(0.15)}
            style={{animation:'siScan 2.2s ease-in-out infinite'}}/>
          <defs>
            <linearGradient id='siMG' x1='0' y1='0' x2='30' y2='46' gradientUnits='userSpaceOnUse'>
              <stop offset='0%'   stopColor='#00f5ff' stopOpacity='0.95'/>
              <stop offset='50%'  stopColor='#ff0080' stopOpacity='0.65'/>
              <stop offset='100%' stopColor='#00f5ff' stopOpacity='0.95'/>
            </linearGradient>
            <linearGradient id='siWG' x1='0' y1='0' x2='0' y2='11' gradientUnits='userSpaceOnUse'>
              <stop offset='0%'   stopColor='#ffffff' stopOpacity='0.98'/>
              <stop offset='100%' stopColor='#00f5ff' stopOpacity='0.7'/>
            </linearGradient>
          </defs>
        </svg>

        {/* 4 corner spark dots */}
        {[
          {top:'6px',    left:'6px',    delay:'0s'},
          {top:'6px',    right:'6px',   delay:'0.5s'},
          {bottom:'6px', left:'6px',    delay:'1s'},
          {bottom:'6px', right:'6px',   delay:'1.5s'},
        ].map((s,i) => (
          <div key={i} style={{
            position:'absolute', width:'4px', height:'4px', borderRadius:'50%',
            background:'#00f5ff',
            boxShadow:`0 0 6px ${cyan(1)}, 0 0 14px ${cyan(0.8)}`,
            animation:'siSparkBlink 2s ease-in-out infinite',
            animationDelay:s.delay,
            ...s,
          }}/>
        ))}
      </div>

      {/* ── DOWN chevrons — click = backward ── */}
      <div
        onClick={() => handleClick(-1)}
        onMouseEnter={() => setHoverBot(true)}
        onMouseLeave={() => setHoverBot(false)}
        style={{
          display:'flex', flexDirection:'column', alignItems:'center', gap:'1px',
          cursor:'pointer', padding:'6px 14px',
          position:'relative',
        }}
      >
        {[2,1,0].map(i => (
          <div key={i} style={{
            width: hoverBot ? '17px' : '13px',
            height: hoverBot ? '17px' : '13px',
            borderRight:  `${hoverBot?2.2:1.6}px solid ${hoverBot ? pink(0.9) : cyan(0.2 + i*0.25)}`,
            borderBottom: `${hoverBot?2.2:1.6}px solid ${hoverBot ? pink(0.9) : cyan(0.2 + i*0.25)}`,
            transform:'rotate(45deg)',
            marginTop:'-5px',
            animation:'siChevronDown 1.8s ease-in-out infinite',
            animationDelay:`${(2-i) * 0.15}s`,
            filter:`drop-shadow(0 0 ${hoverBot ? 8 : 3+i*2}px ${hoverBot ? pink(0.8) : cyan(0.3+i*0.2)})`,
            transition:'all 0.2s ease',
          }}/>
        ))}
        {/* hover label */}
        {hoverBot && (
          <div style={{
            position:'absolute', bottom:'-18px',
            fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif",
            letterSpacing:'0.2em', color:pink(0.85),
            textShadow:`0 0 8px ${pink(0.6)}`,
            whiteSpace:'nowrap', pointerEvents:'none',
            animation:'siReveal 0.2s ease forwards',
          }}>BACK</div>
        )}
        {/* click ripple */}
        {ripple==='bot' && (
          <div style={{
            position:'absolute', inset:0, borderRadius:'50%',
            border:`1.5px solid ${pink(0.9)}`,
            animation:'siRipple 0.5s ease-out forwards',
            pointerEvents:'none',
          }}/>
        )}
      </div>
    </div>
  )
}

// ─── Waypoint HUD ─────────────────────────────────────────────────────────────
function WaypointHUD({ currentWp, numWps, visible }) {
  if (!visible || numWps < 2) return null
  const display = Math.min(currentWp + 1, numWps)
  const pct = ((display - 1) / (numWps - 1)) * 100
  return (
    <div style={{ position:'fixed', bottom:'28px', right:'28px', zIndex:150, display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'6px', opacity:visible?1:0, transition:'opacity 0.5s ease', pointerEvents:'none' }}>
      <div style={{ width:'2px', height:'60px', background:'rgba(0,245,255,0.1)', borderRadius:'2px', position:'relative', alignSelf:'center', overflow:'hidden' }}>
        <div style={{ position:'absolute', bottom:0, left:0, right:0, height:`${pct}%`, background:'linear-gradient(0deg,#00f5ff,#BFF9FF)', borderRadius:'2px', transition:'height 0.4s ease', boxShadow:'0 0 8px rgba(0,245,255,0.8)' }}/>
      </div>
      <div style={{ background:'rgba(0,4,14,0.85)', border:'1px solid rgba(0,245,255,0.25)', borderRadius:'6px', padding:'5px 10px', backdropFilter:'blur(8px)', display:'flex', alignItems:'baseline', gap:'3px' }}>
        <span style={{ color:'#00f5ff', fontSize:'0.75rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700, textShadow:'0 0 10px rgba(0,245,255,0.7)' }}>{String(display).padStart(2,'0')}</span>
        <span style={{ color:'rgba(0,245,255,0.3)', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif" }}>/</span>
        <span style={{ color:'rgba(0,245,255,0.4)', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif" }}>{String(numWps).padStart(2,'0')}</span>
      </div>
    </div>
  )
}

// ─── Progress Filler Bar (shown when at a section waypoint) ─────────────────
function FillerBar({ progress, label }) {
  return (
    <div style={{
      position:'fixed', top:0, left:0, right:0, zIndex:190,
      padding:'0 0 0 0',
    }}>
      <div style={{
        height:'3px',
        background:'rgba(0,245,255,0.08)',
        position:'relative', overflow:'hidden',
      }}>
        <div style={{
          position:'absolute', top:0, left:0,
          height:'100%',
          width:`${progress*100}%`,
          background:'linear-gradient(90deg,#00f5ff,#ff0080)',
          boxShadow:'0 0 12px rgba(0,245,255,0.8)',
          transition:'width 0.3s ease',
        }}/>
      </div>
    </div>
  )
}

// ─── Full-screen Section Panel ───────────────────────────────────────────────
function SectionPanel({ section, visible, scrollsLeft }) {
  const absorbed = SCROLL_THRESHOLD - scrollsLeft
  const pw = useWindowWidth()
  const isMobile = pw <= 500
  const [isOpen,      setIsOpen]      = useState(false)
  const [closing,     setClosing]     = useState(false)
  const [shownSection,setShownSection]= useState(section)

  useEffect(() => {
    if (visible && section) {
      setShownSection(section)
      setClosing(false)
      setIsOpen(true)
    } else if (isOpen) {
      setClosing(true)
      const t = setTimeout(() => { setIsOpen(false); setClosing(false) }, 520)
      return () => clearTimeout(t)
    }
  }, [visible, section])

  if (!isOpen && !closing) return null

  const panels = {
    about:        <AboutContent />,
    education:    <EducationContent />,
    skills:       <SkillsContent />,
    experience:   <ExperienceContent />,
    nasa:         <NasaContent />,
    projects1:    <Projects1Content />,
    projects2:    <Projects2Content />,
    projects3:    <Projects3Content />,
    leadership:   <LeadershipContent />,
    achievements: <AchievementsContent />,
    contact:      <ContactContent />,
  }

  const titles = {
    about:        { tag:'MISSION BRIEFING',        title:'ABOUT THE PILOT'       },
    education:    { tag:'ACADEMY LOG',             title:'EDUCATION'             },
    skills:       { tag:'TECH ARSENAL',            title:'SKILLS'                },
    experience:   { tag:'MISSION CONTROL',         title:'EXPERIENCE'            },
    nasa:         { tag:'DEEP SPACE OBSERVATORY',  title:'NASA AWG'              },
    projects1:    { tag:'PROJECT LAB α',           title:'PROJECTS I'            },
    projects2:    { tag:'PROJECT LAB β',           title:'PROJECTS II'           },
    projects3:    { tag:'PROJECT LAB γ',           title:'PROJECTS III'          },
    leadership:   { tag:'COMMAND BRIDGE',          title:'LEADERSHIP'            },
    achievements: { tag:'TROPHY HALL',             title:'ACHIEVEMENTS'          },
    contact:      { tag:'RETURN BEACON',           title:'CONTACT'               },
  }
  const info = titles[shownSection] || { tag:'', title:'' }

  return (
    <div style={{
      position:'fixed', inset:0, zIndex:100,
      display:'flex', alignItems:'center', justifyContent:'center',
      pointerEvents: closing ? 'none' : 'auto',
      padding: isMobile ? '54px 6px 6px' : '64px 40px 56px',
      animation: closing ? 'overlayClose 0.52s ease forwards' : 'overlayOpen 0.38s ease forwards',
    }}>
      <div style={{
        width:'100%', maxWidth:'1060px',
        maxHeight: isMobile ? 'calc(100vh - 70px)' : 'calc(100vh - 124px)',
        background:'linear-gradient(150deg,rgba(0,4,14,0.99) 0%,rgba(0,12,26,0.98) 55%,rgba(0,6,16,0.99) 100%)',
        borderRadius:'3px',
        border:'1.5px solid rgba(0,245,255,0.55)',
        boxShadow:`
          0 0 0 1px rgba(0,245,255,0.07),
          0 0 60px rgba(0,245,255,0.14),
          0 0 130px rgba(0,245,255,0.06),
          0 30px 80px rgba(0,0,0,0.8),
          inset 0 0 120px rgba(0,0,0,0.65)
        `,
        position:'relative',
        overflow:'hidden',
        display:'flex', flexDirection:'column',
        animation: closing
          ? 'panelClose 0.52s cubic-bezier(0.4,0,1,1) forwards'
          : 'panelOpen  0.46s cubic-bezier(0,0,0.2,1) forwards',
      }}>

        {/* Circuit / grid background */}
        <div style={{
          position:'absolute', inset:0, pointerEvents:'none', zIndex:0,
          backgroundImage:`
            repeating-linear-gradient(0deg,  transparent, transparent 47px, rgba(0,245,255,0.04) 47px, rgba(0,245,255,0.04) 48px),
            repeating-linear-gradient(90deg, transparent, transparent 47px, rgba(0,245,255,0.04) 47px, rgba(0,245,255,0.04) 48px)
          `,
          animation:'gridPulse 4s ease-in-out infinite',
        }}/>

        {/* Radial glow center */}
        <div style={{
          position:'absolute', inset:0, pointerEvents:'none', zIndex:0,
          background:'radial-gradient(ellipse 70% 50% at 50% 50%, rgba(0,245,255,0.04) 0%, transparent 70%)',
        }}/>

        {/* Opening scan sweep */}
        {!closing && (
          <div style={{
            position:'absolute', left:0, right:0, height:'4px', zIndex:20,
            background:'linear-gradient(90deg,transparent 5%,rgba(0,245,255,0.7) 35%,rgba(255,0,128,0.5) 50%,rgba(0,245,255,0.7) 65%,transparent 95%)',
            boxShadow:'0 0 18px rgba(0,245,255,0.8)',
            animation:'scanSweep 0.65s ease-out forwards',
            pointerEvents:'none',
          }}/>
        )}

        {/* Big corner brackets */}
        {[
          {top:0,    left:0,  borderTop:'2.5px solid #00f5ff', borderLeft:'2.5px solid #00f5ff'},
          {top:0,    right:0, borderTop:'2.5px solid #00f5ff', borderRight:'2.5px solid #00f5ff'},
          {bottom:0, left:0,  borderBottom:'2.5px solid #00f5ff', borderLeft:'2.5px solid #00f5ff'},
          {bottom:0, right:0, borderBottom:'2.5px solid #00f5ff', borderRight:'2.5px solid #00f5ff'},
        ].map((s,i)=>(
          <div key={i} style={{
            position:'absolute', width:'56px', height:'56px', zIndex:10, ...s,
            animation:'cornerPulse 2.8s ease-in-out infinite',
            animationDelay:`${i*0.18}s`,
          }}/>
        ))}

        {/* Inner corner dots */}
        {[
          {top:'57px',  left:'57px'},
          {top:'57px',  right:'57px'},
          {bottom:'57px',left:'57px'},
          {bottom:'57px',right:'57px'},
        ].map((s,i)=>(
          <div key={i} style={{
            position:'absolute', width:'4px', height:'4px', borderRadius:'50%',
            background:'#00f5ff', zIndex:10, ...s,
            boxShadow:'0 0 8px #00f5ff, 0 0 16px rgba(0,245,255,0.6)',
            animation:'dotBlink 2.5s ease-in-out infinite',
            animationDelay:`${i*0.22}s`,
          }}/>
        ))}

        {/* Top scan bar */}
        <div style={{
          height:'3px', flexShrink:0, zIndex:5, position:'relative',
          background:'linear-gradient(90deg,transparent 0%,#00f5ff 25%,#ff0080 50%,#00f5ff 75%,transparent 100%)',
          backgroundSize:'300% 100%',
          animation:'topBarScan 2.5s linear infinite',
          boxShadow:'0 0 16px rgba(0,245,255,0.7)',
        }}/>

        {/* Header */}
        <div style={{
          padding: isMobile ? '6px 10px 6px' : '16px 52px 14px', position:'relative', zIndex:5,
          borderBottom:'1px solid rgba(0,245,255,0.1)',
          flexShrink:0,
          display:'flex', alignItems:'flex-start', justifyContent:'space-between',
          background:'linear-gradient(90deg,rgba(0,245,255,0.03) 0%,transparent 60%)',
        }}>
          <div>
            <div style={{
              color: shownSection==='nasa' ? 'rgba(191,249,255,0.65)' : 'rgba(0,245,255,0.55)', fontSize:'0.46rem',
              fontFamily:"'Orbitron',sans-serif", letterSpacing: isMobile ? '0.2em' : '0.38em',
              marginBottom: isMobile ? '4px' : '8px', display:'flex', alignItems:'center', gap:'8px',
            }}>
              {!isMobile && <span style={{display:'inline-block',width:'28px',height:'1px',background: shownSection==='nasa'?'rgba(191,249,255,0.45)':'rgba(0,245,255,0.45)'}}/>}
              ◈ {info.tag} ◈
              {!isMobile && <span style={{display:'inline-block',width:'28px',height:'1px',background: shownSection==='nasa'?'rgba(191,249,255,0.45)':'rgba(0,245,255,0.45)'}}/>}
            </div>
            <h2 style={{
              color: shownSection==='nasa' ? '#BFF9FF' : '#00f5ff', margin:0,
              fontSize: isMobile ? '0.8rem' : 'clamp(1.7rem,3.2vw,2.5rem)',
              fontWeight:900,
              fontFamily:"'Orbitron',sans-serif",
              letterSpacing:'0.1em',
              textShadow: shownSection==='nasa' ? '0 0 40px rgba(191,249,255,0.6)' : '0 0 30px rgba(0,245,255,0.4)',
            }}>{info.title}</h2>
          </div>

          {/* Scroll counter */}
          <div style={{display:'flex',gap:'5px',alignItems:'center',flexShrink:0,paddingTop: isMobile ? '4px' : '10px'}}>
            {[0,1,2].map(i=>(
              <div key={i} style={{
                width: i<absorbed?'30px':'10px', height:'10px',
                borderRadius:'99px',
                background: i<absorbed?'linear-gradient(90deg,#00f5ff,#ff0080)':'rgba(0,245,255,0.08)',
                border:'1px solid rgba(0,245,255,0.28)',
                transition:'all 0.45s cubic-bezier(0,0,0.2,1)',
                boxShadow: i<absorbed?'0 0 14px rgba(0,245,255,0.75)':'none',
              }}/>
            ))}
            <span style={{
              color:'rgba(0,245,255,0.4)', fontSize:'0.48rem',
              fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.13em', marginLeft:'10px',
              whiteSpace:'nowrap',
            }}>
              {''}
            </span>
          </div>
        </div>

        {/* Scrollable content */}
        <div style={{flex:1, minHeight:0, overflowY:'auto', padding: isMobile ? '6px 8px 10px' : '22px 52px 36px', position:'relative', zIndex:5}}>
          {panels[shownSection]}
        </div>

        {/* Footer progress */}
        <div style={{
          padding: isMobile ? '6px 14px 8px' : '8px 52px 12px', flexShrink:0, zIndex:5, position:'relative',
          borderTop:'1px solid rgba(0,245,255,0.08)',
          background:'rgba(0,0,0,0.55)',
          display:'flex', alignItems:'center', gap:'16px',
        }}>
          <div style={{flex:1,height:'2px',borderRadius:'99px',background:'rgba(0,245,255,0.06)',overflow:'hidden'}}>
            <div style={{
              height:'100%', borderRadius:'99px',
              width:`${Math.min(100,(absorbed/3)*100)}%`,
              background:'linear-gradient(90deg,#00f5ff,#ff0080)',
              transition:'width 0.45s ease',
              boxShadow:'0 0 14px rgba(0,245,255,0.85)',
            }}/>
          </div>
          <span style={{
            color:'rgba(0,245,255,0.3)', fontSize:'0.44rem',
            fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em',
            whiteSpace:'nowrap', flexShrink:0,
          }}>SCROLL TO ADVANCE</span>
        </div>

        {/* Bottom scan bar */}
        <div style={{
          height:'3px', flexShrink:0, zIndex:5,
          background:'linear-gradient(90deg,transparent 0%,rgba(0,245,255,0.5) 30%,rgba(255,0,128,0.4) 50%,rgba(0,245,255,0.5) 70%,transparent 100%)',
          boxShadow:'0 0 10px rgba(0,245,255,0.4)',
        }}/>
      </div>
    </div>
  )
}

// ─── PORTFOLIO COMPONENTS ────────────────────────────────────────────────────

// Shared mini helpers
const NeonTag = ({ children, color='#00f5ff', delay=0 }) => (
  <span style={{
    color: `${color}cc`, fontSize:'0.44rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em',
    border:`1px solid ${color}44`, borderRadius:'3px', padding:'2px 7px',
    background:`${color}0a`, animation:`revealUp 0.4s ${delay}s both`,
    whiteSpace:'nowrap', display:'inline-block',
  }}>{children}</span>
)

const SectionLabel = ({ children, color='rgba(0,245,255,0.5)' }) => (
  <div style={{ color, fontSize:'0.46rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.32em', marginBottom:'18px', display:'flex', alignItems:'center', gap:'10px' }}>
    <span style={{ display:'inline-block', width:'30px', height:'1px', background:color }}/>
    {children}
    <span style={{ display:'inline-block', width:'30px', height:'1px', background:color }}/>
  </div>
)

// ─── 1. ABOUT ────────────────────────────────────────────────────────────────
function AboutContent() {
  const traits = [
    { icon:'⬡', color:'#00f5ff', glow:'0,245,255', title:'DATA SCIENCE', desc:'Machine learning, EDA, predictive modeling — turning raw data into decisions.' },
    { icon:'◈', color:'#E8FBFF', glow:'200,240,255', title:'FULL STACK + APP DEV', desc:'End-to-end products: React frontends, Node backends, Flutter mobile apps.' },
    { icon:'★', color:'#ffd700', glow:'255,215,0', title:'COMMUNITY BUILDER', desc:'Founded GRID — 2000+ developers, students & professionals in one network.' },
  ]
  return (
    <div>
      <SectionLabel>ABOUT THE PILOT</SectionLabel>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'28px', alignItems:'start' }}>
        {/* Left: Bio */}
        <div>
          {/* Avatar */}
          <div style={{ display:'flex', alignItems:'center', gap:'16px', marginBottom:'22px', animation:'revealUp 0.4s 0s both' }}>
            <div style={{
              width:'72px', height:'72px', borderRadius:'12px', flexShrink:0,
              background:'linear-gradient(135deg,rgba(0,245,255,0.15),rgba(0,245,255,0.04))',
              border:'2px solid rgba(0,245,255,0.4)',
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:'0 0 28px rgba(0,245,255,0.2)',
            }}>
              <span style={{ color:'#00f5ff', fontSize:'1.8rem', fontFamily:"'Orbitron',sans-serif", fontWeight:900 }}>GR</span>
            </div>
            <div>
              <div style={{ color:'#ffffff', fontSize:'1.15rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700, letterSpacing:'0.1em', marginBottom:'4px' }}>GANPATI RAJ</div>
              <div style={{ color:'rgba(0,245,255,0.65)', fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em' }}>DATA SCIENTIST · FULL STACK DEV</div>
            </div>
          </div>

          <p style={{ color:'rgba(255,255,255,0.75)', fontSize:'0.9rem', lineHeight:1.85, fontFamily:"'Rajdhani',sans-serif", marginBottom:'16px', animation:'revealUp 0.4s 0.1s both' }}>
            A cross-domain builder — Data Science, full-stack web, and mobile apps, end to end.
          </p>
          <p style={{ color:'rgba(255,255,255,0.6)', fontSize:'0.85rem', lineHeight:1.8, fontFamily:"'Rajdhani',sans-serif", marginBottom:'22px', animation:'revealUp 0.4s 0.15s both' }}>
            2nd-year B.Tech Electrical Engineering student who ships instead of just studying: 6 production-level apps live, a 2000+ member community built from scratch, and active research with NASA's AI/ML Analysis Working Group.
          </p>

          <div style={{ display:'flex', gap:'8px', flexWrap:'wrap', animation:'revealUp 0.4s 0.2s both' }}>
            <NeonTag color='#00f5ff'>PYTHON</NeonTag>
            <NeonTag color='#ff0080'>REACT.JS</NeonTag>
            <NeonTag color='#00ff88'>FLUTTER</NeonTag>
            <NeonTag color='#ffd700' delay={0.05}>NASA CITIZEN SCIENTIST</NeonTag>
          </div>
        </div>

        {/* Right: Trait cards */}
        <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
          {traits.map((t,i)=>(
            <div key={i} style={{
              padding:'16px 18px', borderRadius:'6px',
              border:`1px solid rgba(${t.glow},0.2)`,
              background:`linear-gradient(135deg,rgba(${t.glow},0.06),rgba(0,4,14,0.8))`,
              animation:`revealUp 0.4s ${i*0.12}s both`,
              transition:'all 0.25s ease',
            }}
              onMouseEnter={e=>{ e.currentTarget.style.borderColor=`rgba(${t.glow},0.55)`; e.currentTarget.style.boxShadow=`0 0 22px rgba(${t.glow},0.14)` }}
              onMouseLeave={e=>{ e.currentTarget.style.borderColor=`rgba(${t.glow},0.2)`; e.currentTarget.style.boxShadow='none' }}
            >
              <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'6px' }}>
                <span style={{ color:t.color, fontSize:'1rem', filter:`drop-shadow(0 0 8px ${t.color}88)` }}>{t.icon}</span>
                <span style={{ color:t.color, fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em', fontWeight:700 }}>{t.title}</span>
              </div>
              <div style={{ color:'rgba(255,255,255,0.5)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.55 }}>{t.desc}</div>
            </div>
          ))}
          {/* Status */}
          <div style={{ display:'flex', alignItems:'center', gap:'8px', padding:'10px 16px', border:'1px solid rgba(0,255,136,0.2)', borderRadius:'5px', background:'rgba(0,255,136,0.04)', animation:'revealUp 0.4s 0.36s both' }}>
            <div style={{ width:'8px', height:'8px', borderRadius:'50%', background:'#00ff88', boxShadow:'0 0 10px #00ff88', flexShrink:0 }}/>
            <span style={{ color:'#00ff88', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.14em' }}>AVAILABLE FOR OPPORTUNITIES</span>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── 2. EDUCATION ─────────────────────────────────────────────────────────────
function EducationContent() {
  const entries = [
    {
      period:'2024 – 2028', color:'#00f5ff', glow:'0,245,255',
      institution:'Haldia Institute of Technology', location:'Haldia, West Bengal',
      degree:'B.Tech — Electrical Engineering',
      status:'ONGOING', icon:'🎓',
      detail:'Core courses include circuit theory, microprocessors, control systems — combined with self-driven expertise in data science, ML, and full-stack development.',
    },
    {
      period:'2024', color:'#ff0080', glow:'255,0,128',
      institution:'SMGK High School', location:'Masaurhi, Patna, Bihar',
      degree:'Class XII — CBSE', score:'78.6%',
      status:'COMPLETED', icon:'◈',
      detail:'Science stream with Physics, Chemistry, Mathematics.',
    },
    {
      period:'2022', color:'#00ff88', glow:'0,255,136',
      institution:'SMGK High School', location:'Masaurhi, Patna, Bihar',
      degree:'Class X — CBSE', score:'88.5%',
      status:'COMPLETED', icon:'◈',
      detail:'Strong academic foundation with distinction in Mathematics and Science.',
    },
  ]
  return (
    <div>
      <SectionLabel>ACADEMIC TIMELINE</SectionLabel>
      <div style={{ display:'flex', flexDirection:'column', gap:'16px', position:'relative' }}>
        {/* Timeline line */}
        <div style={{ position:'absolute', left:'28px', top:'20px', bottom:'20px', width:'2px', background:'linear-gradient(180deg,#00f5ff,#ff0080,#00ff88)', opacity:0.25, zIndex:0 }}/>
        {entries.map((e,i)=>(
          <div key={i} style={{
            display:'flex', gap:'20px', alignItems:'flex-start',
            padding:'20px 22px', borderRadius:'6px',
            border:`1px solid rgba(${e.glow},0.2)`,
            background:`linear-gradient(135deg,rgba(0,4,14,0.95),rgba(${e.glow},0.04))`,
            animation:`revealUp 0.45s ${i*0.14}s both`,
            transition:'all 0.28s ease', position:'relative', zIndex:1,
          }}
            onMouseEnter={el=>{ el.currentTarget.style.borderColor=`rgba(${e.glow},0.55)`; el.currentTarget.style.transform='translateX(4px)' }}
            onMouseLeave={el=>{ el.currentTarget.style.borderColor=`rgba(${e.glow},0.2)`; el.currentTarget.style.transform='translateX(0)' }}
          >
            {/* Timeline dot */}
            <div style={{ width:'56px', flexShrink:0, display:'flex', flexDirection:'column', alignItems:'center', gap:'6px' }}>
              <div style={{ width:'38px', height:'38px', borderRadius:'8px', background:`rgba(${e.glow},0.1)`, border:`1.5px solid rgba(${e.glow},0.4)`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.1rem', boxShadow:`0 0 16px rgba(${e.glow},0.2)` }}>{e.icon}</div>
              <span style={{ color:`rgba(${e.glow},0.7)`, fontSize:'0.44rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.08em', textAlign:'center' }}>{e.period}</span>
            </div>

            <div style={{ flex:1 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'4px', flexWrap:'wrap', gap:'6px' }}>
                <span style={{ color:'#ffffff', fontSize:'1.05rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:700, letterSpacing:'0.05em', textTransform:'uppercase' }}>{e.institution}</span>
                <span style={{ color: e.status==='ONGOING'?'#00ff88':`rgba(${e.glow},0.7)`, fontSize:'0.44rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em', border:`1px solid ${e.status==='ONGOING'?'rgba(0,255,136,0.35)':`rgba(${e.glow},0.3)`}`, borderRadius:'3px', padding:'2px 8px', background: e.status==='ONGOING'?'rgba(0,255,136,0.06)':'transparent' }}>{e.status}</span>
              </div>
              <div style={{ color:`rgba(${e.glow},0.8)`, fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em', marginBottom:'4px' }}>{e.degree}</div>
              <div style={{ color:'rgba(255,255,255,0.35)', fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em', marginBottom:'10px' }}>📍 {e.location}</div>
              {e.score && <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'10px' }}>
                <span style={{ color:'rgba(255,255,255,0.4)', fontSize:'0.58rem', fontFamily:"'Rajdhani',sans-serif" }}>Score:</span>
                <span style={{ color:`rgba(${e.glow},0.9)`, fontSize:'0.75rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700 }}>{e.score}</span>
              </div>}
              <div style={{ color:'rgba(255,255,255,0.45)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.6 }}>{e.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── 3. SKILLS ───────────────────────────────────────────────────────────────
function SkillsContent() {
  const panels = [
    {
      title:'CORE LANGUAGES', color:'#00FFA3', glow:'0,255,163', icon:'{ }',
      skills:['Python','JavaScript','SQL','C / C++'],
    },
    {
      title:'DATA SCIENCE STACK', color:'#00FFA3', glow:'0,255,163', icon:'◎',
      skills:['Pandas','NumPy','Matplotlib','Seaborn','Scikit-learn','Machine Learning','Data Analysis'],
    },
    {
      title:'FULL-STACK, APP & TOOLS', color:'#00FFA3', glow:'0,255,163', icon:'◈',
      skills:['React.js','Node.js','Express.js','HTML/CSS','Tailwind CSS','Flutter','Dart','Firebase','MongoDB','MySQL','Git','GitHub','VS Code','Postman','Figma','REST APIs'],
    },
  ]
  return (
    <div>
      {/* Hook line */}
      <div style={{ color:'rgba(0,255,163,0.85)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:700, letterSpacing:'0.06em', marginBottom:'20px', animation:'revealUp 0.4s 0s both', textShadow:'0 0 14px rgba(0,255,163,0.4)' }}>
        One stack, zero gaps — data pipeline to production app
      </div>
      <SectionLabel color='rgba(0,255,163,0.55)'>TECH ARSENAL</SectionLabel>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'16px' }}>
        {panels.map((c,i)=>(
          <div key={i} style={{
            padding:'18px 16px', borderRadius:'8px',
            border:`1px solid rgba(${c.glow},0.22)`,
            background:`linear-gradient(160deg,rgba(0,4,14,0.95),rgba(${c.glow},0.05))`,
            animation:`revealUp 0.4s ${i*0.12}s both`,
            transition:'all 0.25s ease',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor=`rgba(${c.glow},0.55)`; e.currentTarget.style.boxShadow=`0 0 24px rgba(${c.glow},0.14)` }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor=`rgba(${c.glow},0.22)`; e.currentTarget.style.boxShadow='none' }}
          >
            {/* Top accent */}
            <div style={{ height:'2px', background:`linear-gradient(90deg,transparent,${c.color},transparent)`, marginBottom:'12px', borderRadius:'1px' }}/>
            {/* Category header */}
            <div style={{ display:'flex', alignItems:'center', gap:'8px', marginBottom:'12px', paddingBottom:'8px', borderBottom:`1px solid rgba(${c.glow},0.15)` }}>
              <span style={{ color:c.color, fontSize:'0.9rem', filter:`drop-shadow(0 0 6px ${c.color}88)` }}>{c.icon}</span>
              <span style={{ color:c.color, fontSize:'0.46rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em', fontWeight:700 }}>{c.title}</span>
            </div>
            {/* Skill pills */}
            <div style={{ display:'flex', flexWrap:'wrap', gap:'5px' }}>
              {c.skills.map((s,j)=>(
                <span key={j} style={{
                  color:`rgba(${c.glow},0.8)`, fontSize:'0.65rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:600, letterSpacing:'0.04em',
                  background:`rgba(${c.glow},0.07)`, border:`1px solid rgba(${c.glow},0.2)`,
                  borderRadius:'3px', padding:'3px 8px',
                }}>{s}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Proficiency note */}
      <div style={{ marginTop:'16px', padding:'10px 16px', border:'1px solid rgba(0,255,163,0.1)', borderRadius:'4px', background:'rgba(0,255,163,0.03)', display:'flex', alignItems:'center', gap:'10px' }}>
        <span style={{ color:'rgba(0,255,163,0.4)', fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em' }}>◉</span>
        <span style={{ color:'rgba(255,255,255,0.38)', fontSize:'0.72rem', fontFamily:"'Rajdhani',sans-serif" }}>Actively applying these skills across 7 production projects, internships, and NASA-level research.</span>
      </div>
    </div>
  )
}

// ─── 4. EXPERIENCE ───────────────────────────────────────────────────────────
function ExperienceContent() {
  const bullets = [
    'Hands-on experience in Python, SQL, Machine Learning, and Data Analysis through real-world, industry-mentored projects.',
    'Data wrangling, preprocessing, EDA, visualization, and predictive modeling to solve data-driven problems.',
    'Collaborating with mentors and peers on statistics, ML, and industry-standard data science workflows.',
  ]
  return (
    <div>
      {/* Hook line */}
      <div style={{ color:'rgba(255,184,0,0.9)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:700, letterSpacing:'0.04em', marginBottom:'20px', animation:'revealUp 0.35s 0s both', textShadow:'0 0 14px rgba(255,184,0,0.4)' }}>
        Not a classroom simulation — live, mentor-guided data science work
      </div>
      <SectionLabel color='rgba(255,184,0,0.55)'>MISSION CONTROL</SectionLabel>

      {/* Main experience card */}
      <div style={{
        border:'1.5px solid rgba(255,184,0,0.3)', borderRadius:'8px', overflow:'hidden',
        background:'linear-gradient(160deg,rgba(0,8,20,0.98),rgba(255,184,0,0.04))',
        boxShadow:'0 0 40px rgba(255,184,0,0.08)',
        animation:'revealUp 0.45s 0.05s both',
        marginBottom:'18px',
      }}>
        {/* Card top accent */}
        <div style={{ height:'3px', background:'linear-gradient(90deg,transparent,#00f5ff,transparent)' }}/>

        <div style={{ padding:'24px 28px' }}>
          {/* Header */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'16px', flexWrap:'wrap', gap:'10px' }}>
            <div>
              <div style={{ color:'rgba(255,184,0,0.55)', fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.24em', marginBottom:'6px' }}>◈ INTERNSHIP</div>
              <div style={{ color:'#ffffff', fontSize:'1.3rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700, letterSpacing:'0.08em', marginBottom:'4px' }}>DATA SCIENCE INTERN</div>
              <div style={{ color:'rgba(255,184,0,0.85)', fontSize:'0.85rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:600, letterSpacing:'0.1em' }}>SABUDH FOUNDATION</div>
            </div>
            <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'6px' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'6px', background:'rgba(0,255,136,0.08)', border:'1px solid rgba(0,255,136,0.3)', borderRadius:'20px', padding:'4px 12px' }}>
                <div style={{ width:'7px', height:'7px', borderRadius:'50%', background:'#00ff88', boxShadow:'0 0 8px #00ff88' }}/>
                <span style={{ color:'#00ff88', fontSize:'0.44rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em' }}>ACTIVE</span>
              </div>
              <span style={{ color:'rgba(255,184,0,0.6)', fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em' }}>JUL 2026 — PRESENT</span>
            </div>
          </div>

          {/* Divider */}
          <div style={{ height:'1px', background:'rgba(0,245,255,0.08)', marginBottom:'18px' }}/>

          {/* Bullet points */}
          <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
            {bullets.map((b,i)=>(
              <div key={i} style={{ display:'flex', gap:'12px', animation:`revealUp 0.4s ${i*0.1}s both` }}>
                <span style={{ color:'#00f5ff', fontSize:'0.65rem', marginTop:'2px', flexShrink:0, opacity:0.6 }}>▸</span>
                <span style={{ color:'rgba(255,255,255,0.65)', fontSize:'0.85rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.65 }}>{b}</span>
              </div>
            ))}
          </div>

          {/* Tags */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:'6px', marginTop:'18px' }}>
            {['PYTHON','SQL','MACHINE LEARNING','EDA','DATA VISUALIZATION','PREDICTIVE MODELING'].map((t,i)=>(
              <NeonTag key={i} color='#00f5ff' delay={i*0.04}>{t}</NeonTag>
            ))}
          </div>
        </div>
      </div>

      {/* Timeline note */}
      <div style={{ padding:'12px 18px', border:'1px solid rgba(255,0,128,0.15)', borderRadius:'5px', background:'rgba(255,0,128,0.04)', display:'flex', gap:'12px', alignItems:'center' }}>
        <span style={{ color:'rgba(255,0,128,0.5)', fontSize:'1rem' }}>◎</span>
        <span style={{ color:'rgba(255,255,255,0.45)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif" }}>
          Open to more internship and collaboration opportunities — especially in Data Science, ML Engineering, and Full Stack roles.
        </span>
      </div>
    </div>
  )
}

// ─── 5. NASA ──────────────────────────────────────────────────────────────────
function NasaContent() {
  const highlights = [
    { title:'GLOBAL SELECTION', desc:'Selected as a citizen scientist for NASA\'s AI/ML Analysis Working Group — contributing to real AI/ML research alongside a global network of researchers.', icon:'🛰' },
    { title:'MONTHLY SESSIONS', desc:'Monthly working group sessions: research updates, technical discussions, expert talks.', icon:'◎' },
    { title:'SUB-GROUP RESEARCH', desc:'Actively contributing to sub-group research initiatives in AI/ML.', icon:'⬡' },
  ]
  return (
    <div>
      {/* Hero badge — extra visual budget, brightest on the whole path */}
      <div style={{
        textAlign:'center', marginBottom:'28px', padding:'32px 28px',
        border:'2px solid rgba(191,249,255,0.45)', borderRadius:'12px',
        background:'linear-gradient(160deg,rgba(0,8,20,0.99),rgba(191,249,255,0.06))',
        boxShadow:'0 0 80px rgba(191,249,255,0.18), inset 0 0 100px rgba(0,0,0,0.5)',
        animation:'revealUp 0.5s 0s both', position:'relative', overflow:'hidden',
      }}>
        {/* Ice-cyan corner accents */}
        {[{top:0,left:0,borderTop:'2px solid #BFF9FF',borderLeft:'2px solid #BFF9FF'},{top:0,right:0,borderTop:'2px solid #BFF9FF',borderRight:'2px solid #BFF9FF'},{bottom:0,left:0,borderBottom:'2px solid #BFF9FF',borderLeft:'2px solid #BFF9FF'},{bottom:0,right:0,borderBottom:'2px solid #BFF9FF',borderRight:'2px solid #BFF9FF'}].map((s,i)=>(
          <div key={i} style={{ position:'absolute', width:'36px', height:'36px', ...s, opacity:0.75 }}/>
        ))}

        {/* NASA emblem */}
        <div style={{ fontSize:'3.4rem', marginBottom:'12px', filter:'drop-shadow(0 0 28px rgba(191,249,255,0.8))' }}>🛸</div>
        <div style={{ color:'rgba(191,249,255,0.6)', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.4em', marginBottom:'8px' }}>◈ SELECTED ◈</div>
        <div style={{ color:'#BFF9FF', fontSize:'clamp(1.1rem,2.2vw,1.6rem)', fontFamily:"'Orbitron',sans-serif", fontWeight:900, letterSpacing:'0.1em', textShadow:'0 0 40px rgba(191,249,255,0.8)', marginBottom:'6px', lineHeight:1.25 }}>
          NASA AI/ML ANALYSIS WORKING GROUP
        </div>
        <div style={{ color:'rgba(191,249,255,0.75)', fontSize:'0.68rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', marginBottom:'14px' }}>
          CITIZEN SCIENTIST · NASA CITIZEN SCIENCE PROGRAM
        </div>
        <div style={{ display:'inline-flex', alignItems:'center', gap:'8px', background:'rgba(0,255,136,0.08)', border:'1px solid rgba(0,255,136,0.3)', borderRadius:'20px', padding:'5px 16px' }}>
          <div style={{ width:'7px', height:'7px', borderRadius:'50%', background:'#00ff88', boxShadow:'0 0 10px #00ff88' }}/>
          <span style={{ color:'#00ff88', fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em' }}>ACTIVE — MAR 2026 → PRESENT</span>
        </div>
      </div>

      {/* Highlights */}
      <div style={{ display:'flex', flexDirection:'column', gap:'12px' }}>
        {highlights.map((h,i)=>(
          <div key={i} style={{
            display:'flex', gap:'16px', alignItems:'flex-start',
            padding:'16px 18px', borderRadius:'6px',
            border:'1px solid rgba(191,249,255,0.18)',
            background:'linear-gradient(135deg,rgba(191,249,255,0.04),rgba(0,4,14,0.97))',
            animation:`revealUp 0.4s ${0.15+i*0.12}s both`,
            transition:'all 0.25s ease',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor='rgba(191,249,255,0.5)'; e.currentTarget.style.boxShadow='0 0 24px rgba(191,249,255,0.12)' }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor='rgba(191,249,255,0.18)'; e.currentTarget.style.boxShadow='none' }}
          >
            <div style={{ width:'44px', height:'44px', borderRadius:'8px', background:'rgba(191,249,255,0.08)', border:'1.5px solid rgba(191,249,255,0.35)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.4rem', flexShrink:0 }}>{h.icon}</div>
            <div>
              <div style={{ color:'#BFF9FF', fontSize:'0.52rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', fontWeight:700, marginBottom:'6px' }}>{h.title}</div>
              <div style={{ color:'rgba(255,255,255,0.65)', fontSize:'0.82rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.65 }}>{h.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── 6. PROJECTS I ───────────────────────────────────────────────────────────
function Projects1Content() {
  const projects = [
    {
      color:'#9B5CFF', glow:'155,92,255', num:'01',
      title:'AI GALLERY APP',
      subtitle:'on-device intelligence, zero-lag search',
      stack:['Flutter','Python','TensorFlow','Firebase'],
      bullets:[
        'Engineered an AI-powered gallery app that classifies and organizes images using trained ML models — on-device recognition, smart search, and Firebase-synced cloud storage.',
      ],
    },
    {
      color:'#9B5CFF', glow:'155,92,255', num:'02',
      title:'MOBILE VIDEO EDITOR',
      subtitle:'full editing suite, powered by FFmpeg',
      stack:['Flutter','FFmpeg','Dart'],
      bullets:[
        'Built a mobile video editor with trimming, merging, filters, effects, and transitions — FFmpeg integrated for advanced processing and export.',
      ],
    },
  ]
  return <ProjectList projects={projects} offset={0} accentColor='#9B5CFF' />
}

// ─── 7. PROJECTS II ──────────────────────────────────────────────────────────
function Projects2Content() {
  const projects = [
    {
      color:'#B24BFF', glow:'178,75,255', num:'03',
      title:'VIDEO STREAMING APP',
      subtitle:'full-stack platform, built from scratch',
      stack:['React Native','Node.js','Express.js','MongoDB'],
      bullets:[
        'Engineered a full-stack video streaming platform: RESTful APIs for auth, uploads, watch history, and playlists, with MongoDB models tuned for smooth delivery and playback.',
      ],
    },
    {
      color:'#B24BFF', glow:'178,75,255', num:'04',
      title:'BANKING APP',
      subtitle:'secure by design',
      stack:['Flutter','Node.js','MySQL','JWT'],
      bullets:[
        'Built a secure banking application with JWT authentication, real-time money transfers, and transaction history — MySQL schema engineered for data integrity.',
      ],
    },
  ]
  return <ProjectList projects={projects} offset={2} accentColor='#B24BFF' />
}

// ─── 8. PROJECTS III ─────────────────────────────────────────────────────────
function Projects3Content() {
  const projects = [
    {
      color:'#FF4FD8', glow:'255,79,216', num:'05',
      title:'APP BROWSER',
      subtitle:'fast, private, multi-tab',
      stack:['Flutter','Dart'],
      bullets:[
        'Built a lightweight browser with multi-tab support, bookmarks, history, and incognito mode.',
      ],
    },
    {
      color:'#FF4FD8', glow:'255,79,216', num:'06',
      title:'DATING APP',
      subtitle:'real-time, location-aware',
      stack:['Flutter','Node.js','MongoDB','Socket.io'],
      bullets:[
        'Built a real-time dating app with live matching, Socket.io-powered chat, and geolocation features.',
      ],
    },
    {
      color:'#FF4FD8', glow:'255,79,216', num:'07',
      title:'TARUGUARDIANS CLUB WEBSITE',
      subtitle:'live and running',
      stack:['React.js','Tailwind CSS','Firebase'],
      bullets:[
        'Designed and shipped the official club website — responsive UI, dynamic content, smooth UX.',
      ],
    },
  ]
  return <ProjectList projects={projects} offset={4} accentColor='#FF4FD8' />
}

// ─── Shared project list renderer ────────────────────────────────────────────
function ProjectList({ projects, offset, accentColor }) {
  const labelColor = accentColor ? `${accentColor}88` : 'rgba(0,245,255,0.5)'
  return (
    <div>
      <SectionLabel color={labelColor}>BUILD MANIFEST</SectionLabel>
      <div style={{ display:'flex', flexDirection:'column', gap:'16px' }}>
        {projects.map((p,i)=>(
          <div key={i} style={{
            border:`1.5px solid rgba(${p.glow},0.22)`, borderRadius:'8px', overflow:'hidden',
            background:`linear-gradient(160deg,rgba(0,4,14,0.97),rgba(${p.glow},0.05))`,
            animation:`revealUp 0.4s ${i*0.14}s both`,
            transition:'all 0.28s ease',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor=`rgba(${p.glow},0.6)`; e.currentTarget.style.boxShadow=`0 0 28px rgba(${p.glow},0.15)` }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor=`rgba(${p.glow},0.22)`; e.currentTarget.style.boxShadow='none' }}
          >
            {/* Top accent */}
            <div style={{ height:'2px', background:`linear-gradient(90deg,transparent,${p.color},transparent)` }}/>
            <div style={{ padding:'18px 22px' }}>
              {/* Header */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'8px', gap:'12px', flexWrap:'wrap' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap' }}>
                  <div style={{ color:`rgba(${p.glow},0.45)`, fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em', background:`rgba(${p.glow},0.07)`, border:`1px solid rgba(${p.glow},0.22)`, borderRadius:'4px', padding:'3px 8px' }}>PROJECT {p.num}</div>
                  <span style={{ color:'#ffffff', fontSize:'1.1rem', fontFamily:"'Orbitron',sans-serif", fontWeight:700, letterSpacing:'0.06em', textShadow:`0 0 18px rgba(${p.glow},0.35)` }}>{p.title}</span>
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:'5px', background:'rgba(0,255,136,0.06)', border:'1px solid rgba(0,255,136,0.22)', borderRadius:'3px', padding:'2px 8px' }}>
                  <div style={{ width:'5px', height:'5px', borderRadius:'50%', background:'#00ff88', boxShadow:'0 0 5px #00ff88' }}/>
                  <span style={{ color:'#00ff88', fontSize:'0.42rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.08em' }}>SHIPPED</span>
                </div>
              </div>
              {/* Subtitle */}
              {p.subtitle && (
                <div style={{ color:`rgba(${p.glow},0.65)`, fontSize:'0.7rem', fontFamily:"'Rajdhani',sans-serif", fontStyle:'italic', marginBottom:'10px', letterSpacing:'0.02em' }}>
                  — {p.subtitle}
                </div>
              )}
              {/* Stack tags */}
              <div style={{ display:'flex', flexWrap:'wrap', gap:'5px', marginBottom:'14px' }}>
                {p.stack.map((s,j)=><NeonTag key={j} color={p.color} delay={j*0.04}>{s}</NeonTag>)}
              </div>
              {/* Bullets */}
              <div style={{ display:'flex', flexDirection:'column', gap:'7px' }}>
                {p.bullets.map((b,j)=>(
                  <div key={j} style={{ display:'flex', gap:'10px' }}>
                    <span style={{ color:p.color, fontSize:'0.55rem', marginTop:'3px', flexShrink:0, opacity:0.8 }}>→</span>
                    <span style={{ color:'rgba(255,255,255,0.65)', fontSize:'0.82rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.6 }}>{b}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── 9. LEADERSHIP ───────────────────────────────────────────────────────────
function LeadershipContent() {
  const bullets = [
    'Founded and grew a community of 2000+ working professionals, developers, and students.',
    'Organized webinars, technical discussions, and networking events for the community.',
    'Built and maintained an active, engaged network across multiple platforms.',
  ]
  return (
    <div>
      <SectionLabel color='rgba(255,107,53,0.6)'>COMMAND BRIDGE</SectionLabel>

      {/* Main GRID card */}
      <div style={{
        border:'2px solid rgba(255,107,53,0.35)', borderRadius:'10px', overflow:'hidden',
        background:'linear-gradient(160deg,rgba(8,4,0,0.98),rgba(255,107,53,0.05))',
        boxShadow:'0 0 50px rgba(255,107,53,0.1)',
        animation:'revealUp 0.45s 0s both', marginBottom:'16px',
      }}>
        <div style={{ height:'3px', background:'linear-gradient(90deg,transparent,#FF6B35,transparent)' }}/>
        <div style={{ padding:'26px 30px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'20px', flexWrap:'wrap', gap:'12px' }}>
            <div>
              <div style={{ color:'rgba(255,107,53,0.55)', fontSize:'0.48rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.24em', marginBottom:'6px' }}>◈ FOUNDER & COMMUNITY LEAD</div>
              <div style={{ color:'#ffffff', fontSize:'1.6rem', fontFamily:"'Orbitron',sans-serif", fontWeight:900, letterSpacing:'0.12em', textShadow:'0 0 22px rgba(255,107,53,0.4)', marginBottom:'4px' }}>GRID</div>
              <div style={{ color:'rgba(255,107,53,0.75)', fontSize:'0.58rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em' }}>MAY 2026 — PRESENT</div>
            </div>
            <div style={{ textAlign:'right' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'6px', justifyContent:'flex-end' }}>
                <div style={{ width:'7px', height:'7px', borderRadius:'50%', background:'#00ff88', boxShadow:'0 0 10px #00ff88' }}/>
                <span style={{ color:'#00ff88', fontSize:'0.44rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em' }}>ACTIVE</span>
              </div>
            </div>
          </div>

          {/* 2000+ MEMBERS hero metric — center, glowing */}
          <div style={{ textAlign:'center', padding:'24px 20px', borderRadius:'10px', border:'1.5px solid rgba(255,107,53,0.25)', background:'linear-gradient(160deg,rgba(255,107,53,0.06),rgba(0,0,0,0.7))', marginBottom:'22px' }}>
            <div style={{ color:'#FF6B35', fontSize:'clamp(2.8rem,5vw,4rem)', fontFamily:"'Orbitron',sans-serif", fontWeight:900, textShadow:'0 0 50px rgba(255,107,53,0.7)', lineHeight:1, letterSpacing:'0.04em' }}>2000+</div>
            <div style={{ color:'rgba(255,107,53,0.9)', fontSize:'0.65rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.28em', marginTop:'8px', fontWeight:700 }}>MEMBERS — BUILT FROM ZERO</div>
            <div style={{ color:'rgba(255,255,255,0.35)', fontSize:'0.6rem', fontFamily:"'Rajdhani',sans-serif", marginTop:'6px' }}>WORKING PROFESSIONALS · DEVELOPERS · STUDENTS</div>
          </div>

          {/* Bullets */}
          <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
            {bullets.map((b,i)=>(
              <div key={i} style={{ display:'flex', gap:'12px', animation:`revealUp 0.4s ${0.2+i*0.1}s both` }}>
                <span style={{ color:'#FF6B35', fontSize:'0.65rem', marginTop:'2px', flexShrink:0, opacity:0.8 }}>→</span>
                <span style={{ color:'rgba(255,255,255,0.65)', fontSize:'0.85rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.65 }}>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── 10. ACHIEVEMENTS ────────────────────────────────────────────────────────
function AchievementsContent() {
  const plaques = [
    { val:'06',    label:'Production apps shipped',                   color:'#FFD700', glow:'255,215,0'  },
    { val:'01',    label:'Full-stack platform, live in production',   color:'#FFD700', glow:'255,215,0'  },
    { val:'2000+', label:'Community built from the ground up',        color:'#FFD700', glow:'255,215,0'  },
    { val:'∞',     label:'Hackathons & tech events, consistently active', color:'#FFD700', glow:'255,215,0' },
  ]
  return (
    <div>
      <SectionLabel color='rgba(255,215,0,0.6)'>TROPHY HALL</SectionLabel>
      {/* 4 plaques in a row — stat-card style */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:'16px' }}>
        {plaques.map((pl,i)=>(
          <div key={i} style={{
            padding:'28px 24px', borderRadius:'8px',
            border:`1.5px solid rgba(${pl.glow},0.28)`,
            background:`linear-gradient(150deg,rgba(10,8,0,0.98),rgba(${pl.glow},0.07))`,
            animation:`revealUp 0.4s ${i*0.12}s both`,
            transition:'all 0.28s ease', cursor:'default',
            textAlign:'center', position:'relative', overflow:'hidden',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor=`rgba(${pl.glow},0.7)`; e.currentTarget.style.transform='translateY(-4px)'; e.currentTarget.style.boxShadow=`0 12px 40px rgba(${pl.glow},0.2)` }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor=`rgba(${pl.glow},0.28)`; e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='none' }}
          >
            {/* Top + bottom accent lines */}
            <div style={{ position:'absolute', top:0, left:0, right:0, height:'2px', background:`linear-gradient(90deg,transparent,${pl.color},transparent)` }}/>
            <div style={{ position:'absolute', bottom:0, left:0, right:0, height:'1px', background:`linear-gradient(90deg,transparent,rgba(${pl.glow},0.3),transparent)` }}/>
            {/* Big number */}
            <div style={{ color:pl.color, fontSize:'clamp(2.4rem,4vw,3.2rem)', fontFamily:"'Orbitron',sans-serif", fontWeight:900, textShadow:`0 0 40px rgba(${pl.glow},0.7)`, lineHeight:1, marginBottom:'12px' }}>
              {pl.val}
            </div>
            {/* Label */}
            <div style={{ color:'rgba(255,255,255,0.65)', fontSize:'0.78rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.5, letterSpacing:'0.03em' }}>
              {pl.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── 11. CONTACT ─────────────────────────────────────────────────────────────
function ContactContent() {
  const links = [
    { icon:'☎', label:'PHONE',  value:'9507542854',             href:`tel:+919507542854`,           color:'#00F0FF', glow:'0,240,255',   desc:'Available between 10 AM – 8 PM IST' },
    { icon:'✉', label:'EMAIL',  value:OWNER.email,              href:`mailto:${OWNER.email}`,       color:'#00F0FF', glow:'0,240,255',   desc:'Response within 24 hours' },
    { icon:'⌥', label:'GITHUB', value:OWNER.github,             href:`https://${OWNER.github}`,    color:'#00F0FF', glow:'0,240,255',   desc:'Open source projects and code repositories' },
    { icon:'◎', label:'WEB',    value:OWNER.club,               href:`https://${OWNER.club}`,      color:'#00F0FF', glow:'0,240,255',   desc:'TaruGuardians Club — official website' },
  ]
  return (
    <div>
      {/* Header */}
      <div style={{ textAlign:'center', marginBottom:'24px', animation:'revealUp 0.4s 0s both' }}>
        <div style={{ color:'#00F0FF', fontSize:'clamp(1.4rem,3vw,2.2rem)', fontFamily:"'Orbitron',sans-serif", fontWeight:900, letterSpacing:'0.08em', textShadow:'0 0 40px rgba(0,240,255,0.6)', marginBottom:'8px' }}>
          Let's Build What's Next
        </div>
        <SectionLabel color='rgba(0,240,255,0.5)'>RETURN BEACON — OPEN CHANNEL</SectionLabel>
      </div>

      {/* Contact links */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:'14px', marginBottom:'20px' }}>
        {links.map((l,i)=>(
          <a key={i} href={l.href} target='_blank' rel='noreferrer' style={{
            border:`1.5px solid rgba(${l.glow},0.25)`, borderRadius:'8px',
            background:`linear-gradient(160deg,rgba(0,4,14,0.97),rgba(${l.glow},0.05))`,
            padding:'18px 20px', textDecoration:'none',
            animation:`revealUp 0.4s ${0.1+i*0.1}s both`,
            transition:'all 0.28s ease', display:'block',
          }}
            onMouseEnter={e=>{ e.currentTarget.style.borderColor=`rgba(${l.glow},0.7)`; e.currentTarget.style.boxShadow=`0 0 30px rgba(${l.glow},0.2)`; e.currentTarget.style.transform='translateY(-2px)' }}
            onMouseLeave={e=>{ e.currentTarget.style.borderColor=`rgba(${l.glow},0.25)`; e.currentTarget.style.boxShadow='none'; e.currentTarget.style.transform='translateY(0)' }}
          >
            <div style={{ height:'2px', background:`linear-gradient(90deg,transparent,${l.color},transparent)`, marginBottom:'14px' }}/>
            <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'8px' }}>
              <span style={{ color:l.color, fontSize:'1.1rem', filter:`drop-shadow(0 0 8px ${l.color}88)` }}>{l.icon}</span>
              <span style={{ color:`rgba(${l.glow},0.65)`, fontSize:'0.46rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em' }}>{l.label}</span>
            </div>
            <div style={{ color:'#ffffff', fontSize:'0.82rem', fontFamily:"'Rajdhani',sans-serif", fontWeight:600, marginBottom:'6px', letterSpacing:'0.04em' }}>{l.value}</div>
            <div style={{ color:'rgba(255,255,255,0.35)', fontSize:'0.7rem', fontFamily:"'Rajdhani',sans-serif", lineHeight:1.5 }}>{l.desc}</div>
          </a>
        ))}
      </div>

      {/* CTAs */}
      <div style={{ display:'flex', gap:'14px', justifyContent:'center', flexWrap:'wrap', marginBottom:'18px', animation:'revealUp 0.4s 0.5s both' }}>
        <a href='/Ganpati_Raj_Resume.pdf' download='Ganpati_Raj_Resume.pdf' style={{
          background:'linear-gradient(135deg,rgba(0,240,255,0.15),rgba(0,240,255,0.05))',
          border:'1.5px solid rgba(0,240,255,0.5)', borderRadius:'6px', padding:'12px 28px',
          color:'#00F0FF', fontSize:'0.68rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em',
          fontWeight:700, cursor:'pointer', textDecoration:'none', display:'inline-block',
          boxShadow:'0 0 20px rgba(0,240,255,0.2)',
        }}>[ Download Resume ]</a>
        <a href='https://wa.me/919507542854' target='_blank' rel='noreferrer' style={{
          background:'transparent',
          border:'1.5px solid rgba(0,240,255,0.35)', borderRadius:'6px', padding:'12px 28px',
          color:'rgba(0,240,255,0.8)', fontSize:'0.68rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.16em',
          cursor:'pointer', textDecoration:'none', display:'inline-block',
        }}>[ Message on WhatsApp ]</a>
      </div>

      {/* Location footer */}
      <div style={{ padding:'10px 20px', border:'1px solid rgba(0,240,255,0.08)', borderRadius:'5px', background:'rgba(0,240,255,0.03)', display:'flex', justifyContent:'center', gap:'16px', alignItems:'center', flexWrap:'wrap' }}>
        <span style={{ color:'rgba(0,240,255,0.35)', fontSize:'0.5rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.15em' }}>📍 HALDIA INSTITUTE OF TECHNOLOGY, WEST BENGAL</span>
      </div>
    </div>
  )
}
// ─── DSA Challenges ──────────────────────────────────────────────────────────
const CHALLENGES = [
  {
    id:1,wp:1,fn:'reverseStr',
    title:'STRING REVERSAL',tag:'STRINGS',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Reverse a string without using the built-in .reverse() method.',
    examples:['reverseStr("hello")   →  "olleh"','reverseStr("ab")      →  "ba"'],
    starter:`function reverseStr(s) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn reverseStr;')();if(fn('hello')!=='olleh')throw new Error("reverseStr('hello') → expected 'olleh'");if(fn('')!=='')throw new Error("reverseStr('') → expected ''");if(fn('ab')!=='ba')throw new Error("reverseStr('ab') → expected 'ba'")},
  },
  {
    id:2,wp:2,fn:'findMax',
    title:'FIND MAXIMUM',tag:'ARRAYS',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Return the maximum element in an array without using Math.max().',
    examples:['findMax([3,1,4,1,5,9])  →  9','findMax([-5,-2,-8])     →  -2'],
    starter:`function findMax(arr) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn findMax;')();if(fn([3,1,4,1,5,9,2,6])!==9)throw new Error('findMax([3,1,4,1,5,9,2,6]) → expected 9');if(fn([1])!==1)throw new Error('findMax([1]) → expected 1');if(fn([-5,-2,-8])!==-2)throw new Error('findMax([-5,-2,-8]) → expected -2')},
  },
  {
    id:3,wp:3,fn:'fib',
    title:'FIBONACCI NTH TERM',tag:'RECURSION',difficulty:'MEDIUM',diffColor:'#ffa500',
    desc:'Return the nth Fibonacci number (0-indexed). fib(0)=0, fib(1)=1, fib(2)=1…',
    examples:['fib(7)   →  13','fib(10)  →  55'],
    starter:`function fib(n) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn fib;')();if(fn(0)!==0)throw new Error('fib(0) → expected 0');if(fn(1)!==1)throw new Error('fib(1) → expected 1');if(fn(7)!==13)throw new Error('fib(7) → expected 13');if(fn(10)!==55)throw new Error('fib(10) → expected 55')},
  },
  {
    id:4,wp:4,fn:'isPalindrome',
    title:'PALINDROME CHECK',tag:'STRINGS',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Return true if the string reads the same backward as forward.',
    examples:['isPalindrome("racecar")  →  true','isPalindrome("hello")    →  false'],
    starter:`function isPalindrome(s) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn isPalindrome;')();if(fn('racecar')!==true)throw new Error("isPalindrome('racecar') → expected true");if(fn('hello')!==false)throw new Error("isPalindrome('hello') → expected false");if(fn('a')!==true)throw new Error("isPalindrome('a') → expected true")},
  },
  {
    id:5,wp:5,fn:'sumArray',
    title:'ARRAY SUM',tag:'ARRAYS',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Return the sum of all elements without using .reduce().',
    examples:['sumArray([1,2,3,4,5])  →  15','sumArray([])           →  0'],
    starter:`function sumArray(arr) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn sumArray;')();if(fn([1,2,3,4,5])!==15)throw new Error('sumArray([1,2,3,4,5]) → expected 15');if(fn([])!==0)throw new Error('sumArray([]) → expected 0');if(fn([-1,1])!==0)throw new Error('sumArray([-1,1]) → expected 0')},
  },
  {
    id:6,wp:6,fn:'countVowels',
    title:'COUNT VOWELS',tag:'STRINGS',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Count vowels (a,e,i,o,u) in a string. Case-insensitive.',
    examples:['countVowels("riviera")  →  4','countVowels("HELLO")    →  2'],
    starter:`function countVowels(s) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn countVowels;')();if(fn('riviera')!==4)throw new Error("countVowels('riviera') → expected 4");if(fn('hello')!==2)throw new Error("countVowels('hello') → expected 2");if(fn('AEIOU')!==5)throw new Error("countVowels('AEIOU') → expected 5")},
  },
  {
    id:7,wp:7,fn:'factorial',
    title:'FACTORIAL',tag:'MATH',difficulty:'EASY',diffColor:'#00ff88',
    desc:'Return factorial of n. factorial(0) = 1.',
    examples:['factorial(5)  →  120','factorial(6)  →  720'],
    starter:`function factorial(n) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn factorial;')();if(fn(0)!==1)throw new Error('factorial(0) → expected 1');if(fn(5)!==120)throw new Error('factorial(5) → expected 120');if(fn(6)!==720)throw new Error('factorial(6) → expected 720')},
  },
  {
    id:8,wp:8,fn:'twoSum',
    title:'TWO SUM',tag:'HASH MAP',difficulty:'MEDIUM',diffColor:'#ffa500',
    desc:'Return indices [i,j] of two numbers that add up to target.',
    examples:['twoSum([2,7,11,15], 9)  →  [0,1]','twoSum([3,2,4], 6)      →  [1,2]'],
    starter:`function twoSum(arr, target) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn twoSum;')();if(JSON.stringify(fn([2,7,11,15],9))!==JSON.stringify([0,1]))throw new Error('twoSum([2,7,11,15],9) → expected [0,1]');if(JSON.stringify(fn([3,2,4],6))!==JSON.stringify([1,2]))throw new Error('twoSum([3,2,4],6) → expected [1,2]')},
  },
  {
    id:9,wp:9,fn:'removeDuplicates',
    title:'REMOVE DUPLICATES',tag:'ARRAYS',difficulty:'MEDIUM',diffColor:'#ffa500',
    desc:'Return a new array with all duplicates removed, preserving order.',
    examples:['removeDuplicates([1,2,2,3,3,4])  →  [1,2,3,4]','removeDuplicates([1,1,1])         →  [1]'],
    starter:`function removeDuplicates(arr) {\n  // write your solution here\n  \n}`,
    validate(code){const fn=new Function(code+'\nreturn removeDuplicates;')();if(JSON.stringify(fn([1,2,2,3,3,4]))!==JSON.stringify([1,2,3,4]))throw new Error('removeDuplicates([1,2,2,3,3,4]) → expected [1,2,3,4]');if(JSON.stringify(fn([1,1,1]))!==JSON.stringify([1]))throw new Error('removeDuplicates([1,1,1]) → expected [1]');if(JSON.stringify(fn([]))!==JSON.stringify([]))throw new Error('removeDuplicates([]) → expected []')},
  },
]

// ─── Terminal Bar ─────────────────────────────────────────────────────────────
function TerminalBar({ onClick }) {
  const [blink, setBlink] = useState(true)
  useEffect(() => { const id=setInterval(()=>setBlink(b=>!b),530); return ()=>clearInterval(id) }, [])
  return (
    <div
      onClick={onClick}
      title="Open DSA Terminal (Ctrl+`)"
      style={{
        position:'fixed', bottom:'22px', left:'50%', transform:'translateX(-50%)',
        zIndex:280,
        background:'rgba(10,14,20,0.97)',
        border:'1px solid rgba(0,245,255,0.38)',
        borderRadius:'10px',
        padding:'7px 20px 7px 14px',
        display:'flex', alignItems:'center', gap:'11px',
        cursor:'pointer',
        backdropFilter:'blur(20px)',
        boxShadow:'0 4px 32px rgba(0,0,0,0.6), 0 0 28px rgba(0,245,255,0.12), inset 0 1px 0 rgba(255,255,255,0.06)',
        transition:'border-color 0.22s, box-shadow 0.22s, transform 0.22s',
        userSelect:'none',
        animation:'termPulse 3s ease-in-out infinite',
      }}
      onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.75)';e.currentTarget.style.boxShadow='0 4px 40px rgba(0,0,0,0.7), 0 0 40px rgba(0,245,255,0.28)';e.currentTarget.style.transform='translateX(-50%) translateY(-2px)'}}
      onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.38)';e.currentTarget.style.boxShadow='0 4px 32px rgba(0,0,0,0.6), 0 0 28px rgba(0,245,255,0.12), inset 0 1px 0 rgba(255,255,255,0.06)';e.currentTarget.style.transform='translateX(-50%) translateY(0)'}}
    >
      <div style={{display:'flex',gap:'6px',alignItems:'center',flexShrink:0}}>
        <div style={{width:'10px',height:'10px',borderRadius:'50%',background:'#ff5f56',boxShadow:'0 0 5px #ff5f5699'}}/>
        <div style={{width:'10px',height:'10px',borderRadius:'50%',background:'#ffbd2e',boxShadow:'0 0 5px #ffbd2e99'}}/>
        <div style={{width:'10px',height:'10px',borderRadius:'50%',background:'#27c93f',boxShadow:'0 0 5px #27c93f99'}}/>
      </div>
      <div style={{width:'1px',height:'18px',background:'rgba(0,245,255,0.18)',flexShrink:0}}/>
      <span style={{color:'rgba(0,245,255,0.5)',fontSize:'12px',fontFamily:"'JetBrains Mono',Consolas,monospace"}}>ganpati@portfolio:~$</span>
      <span style={{color:'#e6edf3',fontSize:'12px',fontFamily:"'JetBrains Mono',Consolas,monospace"}}> ./dsa_challenges.sh</span>
      <span style={{
        color:'#00f5ff',fontSize:'14px',
        fontFamily:"'JetBrains Mono',Consolas,monospace",
        opacity:blink?1:0, transition:'opacity 0.1s',
        marginLeft:'-4px',
      }}>▌</span>
      <div style={{
        borderLeft:'1px solid rgba(0,245,255,0.18)',
        paddingLeft:'12px', marginLeft:'2px',
        color:'rgba(0,245,255,0.45)',fontSize:'10px',
        fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em',
        flexShrink:0,
        display:'flex',alignItems:'center',gap:'5px',
      }}>
        <span style={{fontSize:'9px',opacity:0.7}}>⌨</span> OPEN TERMINAL
      </div>
    </div>
  )
}

// ─── Coding Terminal ──────────────────────────────────────────────────────────
function CodingTerminal({ open, onSolve }) {
  const [currentQ, setCurrentQ] = useState(0)
  const [codes, setCodes] = useState(() => CHALLENGES.map(c=>c.starter))
  const [output, setOutput] = useState([])
  const [status, setStatus] = useState('idle')
  const [qLeaving, setQLeaving] = useState(false)
  const [qEntering, setQEntering] = useState(false)
  const [solved, setSolved] = useState(() => Array(9).fill(false))
  const [cursorPos, setCursorPos] = useState({ln:1,col:1})
  const textareaRef = useRef(null)
  const outputRef = useRef(null)

  const challenge = CHALLENGES[Math.min(currentQ, 8)]
  const lineCount = Math.max(14, (codes[currentQ]||'').split('\n').length + 3)

  const updateCursor = ta => {
    const val = ta.value.slice(0, ta.selectionStart)
    const lines = val.split('\n')
    setCursorPos({ln:lines.length, col:lines[lines.length-1].length+1})
  }

  const runCode = () => {
    if (status==='running') return
    setStatus('running')
    setOutput([{t:'cmd',v:`$ node solution.js --test`},{t:'dim',v:'Compiling JavaScript...'}])
    setTimeout(()=>{
      try {
        challenge.validate(codes[currentQ])
        setStatus('success')
        setOutput([
          {t:'cmd',v:`$ node solution.js --test`},
          {t:'ok',v:''},
          {t:'ok',v:`  ✓  Test case 1 — passed`},
          {t:'ok',v:`  ✓  Test case 2 — passed`},
          {t:'ok',v:`  ✓  Test case 3 — passed`},
          {t:'ok',v:''},
          {t:'ok',v:`  ✓  All tests passed for ${challenge.fn}()`},
          {t:'ok',v:'  ─────────────────────────────────────'},
          {t:'ok',v:`  ✓  Code has been successfully compiled and run`},
          {t:'dim',v:''},
          {t:'nav',v:`  ▶  Navigating to WAYPOINT_0${challenge.id}...`},
        ])
        if(outputRef.current) setTimeout(()=>{if(outputRef.current)outputRef.current.scrollTop=9999},50)
        setSolved(prev=>{const n=[...prev];n[currentQ]=true;return n})
        setTimeout(()=>{
          onSolve(challenge.wp)
          if(currentQ<8){
            setQLeaving(true)
            setTimeout(()=>{
              setCurrentQ(q=>q+1)
              setQLeaving(false)
              setQEntering(true)
              setStatus('idle')
              setOutput([])
              setTimeout(()=>setQEntering(false),600)
            },550)
          }
        },1500)
      } catch(e) {
        setStatus('error')
        setOutput([
          {t:'cmd',v:`$ node solution.js --test`},
          {t:'err',v:''},
          {t:'err',v:`  ✗  ${e.message}`},
          {t:'dim',v:''},
          {t:'dim',v:'  Fix your code and try again.'},
        ])
        if(outputRef.current) setTimeout(()=>{if(outputRef.current)outputRef.current.scrollTop=9999},50)
      }
    },750)
  }

  if (!open) return null

  const C = { bg:'#0d1117', sb:'#161b22', border:'#30363d', text:'#e6edf3', dim:'#8b949e', accent:'#00f5ff', ln:'#484f58' }

  return (
    <div style={{
      position:'fixed',top:0,left:0,width:'50vw',height:'100vh',
      background:C.bg,zIndex:200,
      display:'flex',flexDirection:'column',
      borderRight:`1px solid rgba(0,245,255,0.25)`,
      fontFamily:"Consolas,'Courier New',monospace",
      fontSize:'13px',
      animation:'termSlideIn 0.4s cubic-bezier(0.22,1,0.36,1) both',
    }}>

      {/* macOS title bar */}
      <div style={{
        height:'38px',background:'#1c2128',
        display:'flex',alignItems:'center',padding:'0 14px',gap:'12px',
        borderBottom:`1px solid ${C.border}`,flexShrink:0,userSelect:'none',
      }}>
        <div style={{display:'flex',gap:'7px',alignItems:'center',flexShrink:0}}>
          <div style={{width:'12px',height:'12px',borderRadius:'50%',background:'#ff5f56',boxShadow:'0 0 5px #ff5f5666'}}/>
          <div style={{width:'12px',height:'12px',borderRadius:'50%',background:'#ffbd2e',boxShadow:'0 0 5px #ffbd2e66'}}/>
          <div style={{width:'12px',height:'12px',borderRadius:'50%',background:'#27c93f',boxShadow:'0 0 5px #27c93f66'}}/>
        </div>
        <div style={{flex:1,display:'flex',justifyContent:'center'}}>
          <span style={{color:C.dim,fontSize:'12px',letterSpacing:'0.02em'}}>
            ganpati@portfolio — ~/challenges/q{String(currentQ+1).padStart(2,'0')}_{challenge.fn}.js
          </span>
        </div>
        <div style={{
          background:'rgba(0,245,255,0.1)',border:'1px solid rgba(0,245,255,0.3)',
          borderRadius:'5px',padding:'2px 10px',
          color:C.accent,fontSize:'10px',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em',
        }}>Q{currentQ+1}/9</div>
      </div>

      {/* Tab row */}
      <div style={{
        height:'35px',background:C.sb,
        display:'flex',alignItems:'stretch',
        borderBottom:`1px solid ${C.border}`,
        flexShrink:0,
      }}>
        <div style={{
          display:'flex',alignItems:'center',gap:'7px',padding:'0 16px',
          background:C.bg,
          borderTop:`2px solid ${C.accent}`,
          borderRight:`1px solid ${C.border}`,
        }}>
          <span style={{color:'#e8c700',fontSize:'11px'}}>JS</span>
          <span style={{color:C.text,fontSize:'12px'}}>solution.js</span>
          <span style={{color:status==='success'?'#27c93f':status==='error'?'#ff5f56':C.dim,fontSize:'9px'}}>
            {status==='success'?'✓':status==='error'?'✗':'●'}
          </span>
        </div>
        <div style={{display:'flex',alignItems:'center',padding:'0 14px',color:'#484f58',fontSize:'12px'}}>README.md</div>
        <div style={{display:'flex',alignItems:'center',padding:'0 14px',color:'#484f58',fontSize:'12px'}}>tests.js</div>
        <div style={{marginLeft:'auto',display:'flex',alignItems:'center',padding:'0 12px',gap:'8px'}}>
          <span style={{color:'#484f58',fontSize:'10px',fontFamily:"'Orbitron',sans-serif"}}>Ctrl+↵</span>
          <button
            onClick={runCode}
            disabled={status==='running'}
            style={{
              background:status==='running'?'rgba(46,160,67,0.2)':'#238636',
              border:`1px solid ${status==='running'?'#2ea04355':'#2ea043'}`,
              borderRadius:'5px',padding:'4px 16px',
              color:status==='running'?'rgba(255,255,255,0.4)':'#fff',
              fontSize:'11px',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em',
              cursor:status==='running'?'not-allowed':'pointer',
              display:'flex',alignItems:'center',gap:'6px',
              boxShadow:status==='running'?'none':'0 0 16px rgba(35,134,54,0.45)',
              transition:'all 0.2s',
            }}
          >
            {status==='running'?<>⏳ RUNNING</>:<>▶ RUN</>}
          </button>
        </div>
      </div>

      {/* Main area */}
      <div style={{flex:1,display:'flex',overflow:'hidden'}}>

        {/* Sidebar */}
        <div style={{
          width:'196px',background:C.sb,
          borderRight:`1px solid ${C.border}`,
          flexShrink:0,overflowY:'auto',
        }}>
          <div style={{padding:'10px 12px 4px',color:'#8b949e',fontSize:'10px',letterSpacing:'0.12em',textTransform:'uppercase',fontFamily:"'Orbitron',sans-serif"}}>Explorer</div>

          <div style={{padding:'5px 0 2px 14px',color:'#8b949e',fontSize:'10px',letterSpacing:'0.05em'}}>OPEN EDITORS</div>
          <div style={{padding:'3px 8px 3px 22px',background:'rgba(0,245,255,0.07)',display:'flex',alignItems:'center',gap:'6px',color:C.text,fontSize:'12px'}}>
            <span style={{color:'#e8c700',fontSize:'10px'}}>JS</span> solution.js
          </div>

          <div style={{height:'6px'}}/>
          <div style={{padding:'5px 0 2px 14px',color:'#8b949e',fontSize:'10px',letterSpacing:'0.05em'}}>RIVIERA_2026</div>
          <div style={{padding:'3px 8px 3px 14px',display:'flex',alignItems:'center',gap:'5px',color:'#8b949e',cursor:'default',fontSize:'11px'}}>
            <span>▼</span><span>📁</span><span>challenges</span>
          </div>

          {CHALLENGES.map((c,i)=>(
            <div
              key={i}
              onClick={()=>{if(solved[i]||i===currentQ){setCurrentQ(i);setStatus('idle');setOutput([])}}}
              style={{
                padding:'3px 8px 3px 28px',
                display:'flex',alignItems:'center',gap:'5px',
                color:i===currentQ?C.text:solved[i]?'#27c93f':'#484f58',
                background:i===currentQ?'rgba(0,245,255,0.07)':'transparent',
                cursor:solved[i]||i===currentQ?'pointer':'default',
                fontSize:'11px',transition:'background 0.15s',
              }}
              onMouseEnter={e=>{if(solved[i]||i===currentQ)e.currentTarget.style.background='rgba(255,255,255,0.05)'}}
              onMouseLeave={e=>{e.currentTarget.style.background=i===currentQ?'rgba(0,245,255,0.07)':'transparent'}}
            >
              <span style={{color:solved[i]?'#27c93f':'#30363d',fontSize:'9px',flexShrink:0}}>{solved[i]?'✓':'○'}</span>
              <span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>q{String(i+1).padStart(2,'0')}_{c.fn}.js</span>
            </div>
          ))}

          <div style={{height:'8px'}}/>
          <div style={{padding:'5px 0 2px 14px',color:'#8b949e',fontSize:'10px',letterSpacing:'0.05em'}}>OUTLINE</div>
          <div style={{padding:'3px 8px 3px 22px',color:'#484f58',fontSize:'11px'}}>
            <span style={{color:'#d2a8ff'}}>ƒ</span> {challenge.fn}()
          </div>
          <div style={{padding:'3px 8px 3px 22px',color:'#484f58',fontSize:'11px'}}>
            <span style={{color:'#79c0ff'}}>⇄</span> {challenge.tag}
          </div>
        </div>

        {/* Editor + bottom panes */}
        <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>

          {/* Code editor */}
          <div style={{flex:1,display:'flex',overflow:'hidden',minHeight:0}}>
            {/* Line numbers */}
            <div style={{
              width:'44px',background:C.bg,
              borderRight:'1px solid rgba(255,255,255,0.04)',
              padding:'12px 0',textAlign:'right',paddingRight:'8px',
              color:C.ln,fontSize:'12px',lineHeight:'20px',
              overflowY:'hidden',userSelect:'none',flexShrink:0,
            }}>
              {Array.from({length:lineCount},(_,i)=>i+1).map(n=>(
                <div key={n} style={{height:'20px',color:n===cursorPos.ln?'#adbac7':C.ln,background:n===cursorPos.ln?'rgba(255,255,255,0.03)':'transparent'}}>{n}</div>
              ))}
            </div>
            {/* Code textarea */}
            <div style={{flex:1,position:'relative',overflow:'hidden'}}>
              <textarea
                ref={textareaRef}
                value={codes[currentQ]}
                onChange={e=>{const nc=[...codes];nc[currentQ]=e.target.value;setCodes(nc);updateCursor(e.target)}}
                onClick={e=>updateCursor(e.target)}
                onKeyUp={e=>updateCursor(e.target)}
                onKeyDown={e=>{
                  if(e.key==='Tab'){e.preventDefault();const s=e.target.selectionStart,end=e.target.selectionEnd,v=codes[currentQ];const nc=[...codes];nc[currentQ]=v.slice(0,s)+'  '+v.slice(end);setCodes(nc);setTimeout(()=>{if(textareaRef.current){textareaRef.current.selectionStart=s+2;textareaRef.current.selectionEnd=s+2}},0)}
                  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();runCode()}
                }}
                spellCheck={false}
                style={{
                  width:'100%',height:'100%',
                  background:'transparent',
                  color:'#e6edf3',
                  border:'none',outline:'none',
                  fontFamily:"Consolas,'Courier New',monospace",
                  fontSize:'13px',lineHeight:'20px',
                  padding:'12px 16px',
                  resize:'none',overflowY:'auto',
                  caretColor:'#00f5ff',
                  whiteSpace:'pre',
                  tabSize:2,
                }}
              />
            </div>
          </div>

          {/* Bottom panes */}
          <div style={{
            height:'235px',background:'#161b22',
            borderTop:`1px solid ${C.border}`,
            display:'flex',flexShrink:0,
          }}>
            {/* Output panel */}
            <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden',borderRight:`1px solid ${C.border}`}}>
              <div style={{
                height:'30px',background:'#1c2128',
                borderBottom:`1px solid ${C.border}`,
                display:'flex',alignItems:'stretch',padding:'0 4px',
                flexShrink:0,
              }}>
                <div style={{display:'flex',alignItems:'center',padding:'0 12px',borderBottom:`1.5px solid ${C.accent}`,color:C.accent,fontSize:'11px',letterSpacing:'0.05em'}}>TERMINAL</div>
                <div style={{display:'flex',alignItems:'center',padding:'0 10px',color:'#484f58',fontSize:'11px'}}>OUTPUT</div>
                <div style={{display:'flex',alignItems:'center',padding:'0 10px',color:status==='error'?'#ff5f56':'#484f58',fontSize:'11px'}}>
                  PROBLEMS{status==='error'&&<span style={{background:'#ff5f56',color:'#fff',borderRadius:'3px',padding:'0 4px',fontSize:'9px',marginLeft:'4px'}}>1</span>}
                </div>
              </div>
              <div ref={outputRef} style={{
                flex:1,padding:'8px 14px',overflowY:'auto',
                fontFamily:"Consolas,'Courier New',monospace",fontSize:'12px',lineHeight:'19px',
              }}>
                {output.length===0&&(
                  <span style={{color:'#484f58'}}>{'>'} Press <span style={{color:'#2ea043'}}>▶ RUN</span> or <span style={{color:C.accent}}>Ctrl+Enter</span> to execute</span>
                )}
                {output.map((line,i)=>(
                  <div key={i} style={{color:line.t==='cmd'?C.accent:line.t==='ok'?'#27c93f':line.t==='err'?'#ff5f56':line.t==='nav'?'#ffa500':'#8b949e'}}>{line.v}</div>
                ))}
              </div>
            </div>

            {/* Challenge panel */}
            <div style={{width:'235px',flexShrink:0,display:'flex',flexDirection:'column',overflow:'hidden'}}>
              <div style={{
                height:'30px',background:'#1c2128',
                borderBottom:`1px solid ${C.border}`,
                display:'flex',alignItems:'center',padding:'0 12px',
                flexShrink:0,
              }}>
                <span style={{color:C.accent,fontSize:'11px',letterSpacing:'0.05em',paddingBottom:'4px',borderBottom:`1.5px solid ${C.accent}`}}>CHALLENGE</span>
              </div>
              <div style={{
                flex:1,overflowY:'auto',padding:'10px 12px',
                animation:qLeaving?'qOut 0.5s ease forwards':qEntering?'qIn 0.55s ease forwards':'none',
              }}>
                <div style={{display:'flex',alignItems:'center',gap:'5px',marginBottom:'5px',flexWrap:'wrap'}}>
                  <span style={{color:'rgba(0,245,255,0.5)',fontSize:'10px',fontFamily:"'Orbitron',sans-serif"}}>Q{currentQ+1}/9</span>
                  <span style={{
                    color:challenge.diffColor,fontSize:'9px',
                    border:`1px solid ${challenge.diffColor}44`,
                    borderRadius:'3px',padding:'1px 5px',
                    fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.05em',
                  }}>{challenge.difficulty}</span>
                  <span style={{color:'#484f58',fontSize:'9px',fontFamily:"'Orbitron',sans-serif"}}>{challenge.tag}</span>
                </div>
                <div style={{color:C.text,fontSize:'12px',fontWeight:600,marginBottom:'5px',letterSpacing:'0.03em'}}>{challenge.title}</div>
                <div style={{color:C.dim,fontSize:'11px',lineHeight:'16px',marginBottom:'8px'}}>{challenge.desc}</div>
                <div style={{borderTop:`1px solid ${C.border}`,paddingTop:'6px',marginBottom:'8px'}}>
                  {challenge.examples.map((ex,i)=>(
                    <div key={i} style={{color:'#a5d6ff',fontSize:'10px',fontFamily:"Consolas,monospace",marginBottom:'3px'}}>{ex}</div>
                  ))}
                </div>
                <div style={{display:'flex',gap:'4px',flexWrap:'wrap'}}>
                  {CHALLENGES.map((_,i)=>(
                    <div key={i} title={`Q${i+1}`} style={{
                      width:'9px',height:'9px',borderRadius:'50%',
                      background:solved[i]?'#27c93f':i===currentQ?C.accent:'#21262d',
                      border:`1px solid ${solved[i]?'#27c93f':i===currentQ?C.accent:'#30363d'}`,
                      boxShadow:i===currentQ?`0 0 6px ${C.accent}55`:'none',
                      transition:'all 0.3s',
                    }}/>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div style={{
        height:'24px',background:'rgba(0,245,255,0.11)',
        borderTop:'1px solid rgba(0,245,255,0.2)',
        display:'flex',alignItems:'center',padding:'0 12px',gap:'16px',
        flexShrink:0,userSelect:'none',
      }}>
        <span style={{color:C.accent,fontSize:'11px',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em'}}>◈ RIVIERA FEST 2026</span>
        <div style={{display:'flex',gap:'3px',alignItems:'center'}}>
          <span style={{color:'#27c93f',fontSize:'10px'}}>◉</span>
          <span style={{color:C.dim,fontSize:'11px'}}>main</span>
        </div>
        <span style={{color:C.dim,fontSize:'11px'}}>JavaScript</span>
        <span style={{color:C.dim,fontSize:'11px'}}>UTF-8</span>
        <span style={{color:C.dim,fontSize:'11px'}}>Ln {cursorPos.ln}, Col {cursorPos.col}</span>
        <div style={{marginLeft:'auto'}}>
          <span style={{
            color:status==='success'?'#27c93f':status==='error'?'#ff5f56':status==='running'?'#ffa500':C.dim,
            fontSize:'11px',fontFamily:"Consolas,monospace",
          }}>
            {status==='success'?'✓ ALL TESTS PASSED':status==='error'?'✗ TEST FAILED':status==='running'?'⏳ COMPILING...':'○ READY'}
          </span>
        </div>
      </div>
    </div>
  )
}

// ─── App ─────────────────────────────────────────────────────────────────────
export default function App() {
  const sharedRefs = useRef({
    pathT:   { current: 0 },
    targetT: { current: -1 },
    vel:     { current: 0 },
    yaw:     { current: 0 },
    pitch:   { current: -0.04 },
    eyeH:    { current: 100 },
    autoYaw: { current: false },
    wpsRef:  { current: [] },
  }).current

  const [numWps,      setNumWps]      = useState(0)
  const [ready,       setReady]       = useState(false)
  const [loaderVisible, setLoaderVisible] = useState(true)
  const [loaderFading,  setLoaderFading]  = useState(false)
  const [currentWp,   setCurrentWp]   = useState(0)
  const [atHome,      setAtHome]      = useState(true)
  const [activeSection,setActiveSection] = useState(null)
  const [scrollsLeft, setScrollsLeft] = useState(SCROLL_THRESHOLD)
  const [activeNav,   setActiveNav]   = useState('home')
  const [termOpen,    setTermOpen]    = useState(false)
  const [wpFlash,     setWpFlash]     = useState(false)
  const prevWp = useRef(-1)

  useEffect(() => {
    const onKey = e => {
      if ((e.key === '`' && e.ctrlKey) || (e.key === '`' && e.metaKey)) {
        e.preventDefault()
        setTermOpen(o => !o)
      }
      if (e.key === 'Escape') setTermOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const scrollLock = useRef({ lockedWpIdx: -1, count: 0 })

  const navigateToWaypoint = useCallback((wpIdx) => {
    sharedRefs.targetT.current = wpIdx
    sharedRefs.autoYaw.current = false
    const wpData = sharedRefs.wpsRef.current[wpIdx]
    if (wpData) {
      sharedRefs.yaw.current = wpData.yaw
      sharedRefs.pitch.current = -0.04
    }
    scrollLock.current = { lockedWpIdx: -1, count: 0 }
    setScrollsLeft(SCROLL_THRESHOLD)
  }, [])

  useEffect(() => {
    if (!ready) return
    setLoaderFading(true)
    const t = setTimeout(() => setLoaderVisible(false), 950)
    return () => clearTimeout(t)
  }, [ready])

  // Fallback: if 3D never loads (WebGL blocked, GLB 404, etc.),
  // dismiss the loader after 6 s so the UI is still usable
  useEffect(() => {
    const t = setTimeout(() => {
      setReady(true)
    }, 6000)
    return () => clearTimeout(t)
  }, [])

  const getDisplayWpIdx = useCallback((t) => {
    const rounded = Math.round(t)
    if (rounded in SECTION_AT && Math.abs(t - rounded) < 0.28) return rounded
    return -1
  }, [])

  const navigateTo = useCallback((key) => {
    const wp = NAV_WP[key]
    if (wp === undefined) return
    sharedRefs.targetT.current = wp
    sharedRefs.autoYaw.current = false
    sharedRefs.pitch.current = -0.04
    scrollLock.current = { lockedWpIdx: -1, count: 0 }
    setScrollsLeft(SCROLL_THRESHOLD)
    setActiveNav(key)
  }, [])

  useEffect(() => {
    let pressed = false, lastX = 0, lastY = 0
    const onDown = e => { pressed = true; lastX = e.clientX; lastY = e.clientY }
    const onUp   = () => { pressed = false }
    const onMove = e => {
      if (!pressed) return
      if (sharedRefs.targetT.current >= 0) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX; lastY = e.clientY
      sharedRefs.yaw.current   -= dx * 0.0016
      sharedRefs.pitch.current -= dy * 0.0016
      sharedRefs.pitch.current  = Math.max(-1.0, Math.min(1.0, sharedRefs.pitch.current))
      sharedRefs.autoYaw.current = false
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup',   onUp)
    window.addEventListener('mousemove', onMove)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup',   onUp)
      window.removeEventListener('mousemove', onMove)
    }
  }, [])

  useEffect(() => {
    const dragState = { active:false, x:0, y:0 }
    const onTouchStart = e => {
      const t = e.touches[0]
      dragState.active = true; dragState.x = t.clientX; dragState.y = t.clientY
    }
    const onTouchMove = e => {
      if (!dragState.active) return
      const t = e.touches[0]
      const dx = t.clientX - dragState.x, dy = t.clientY - dragState.y
      dragState.x = t.clientX; dragState.y = t.clientY
      if (sharedRefs.targetT.current >= 0) return
      sharedRefs.vel.current -= dy * 0.0003
      sharedRefs.yaw.current -= dx * 0.0022
      if (Math.abs(dy) > Math.abs(dx)) {
        sharedRefs.autoYaw.current = true
      } else {
        sharedRefs.autoYaw.current = false
      }
    }
    const onTouchEnd = () => {
      dragState.active = false
    }
    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove',  onTouchMove,  { passive: true })
    window.addEventListener('touchend',   onTouchEnd)
    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove',  onTouchMove)
      window.removeEventListener('touchend',   onTouchEnd)
    }
  }, [])

  useEffect(() => {
    const onWheel = e => {
      e.preventDefault()
      const norm = e.deltaMode===1 ? 40 : e.deltaMode===2 ? 800 : 1
      const dy = e.deltaY * norm, dx = e.deltaX * norm
      const wpIdx = getDisplayWpIdx(sharedRefs.pathT.current)
      if (wpIdx >= 0) {
        const lock = scrollLock.current
        if (lock.lockedWpIdx !== wpIdx) { lock.lockedWpIdx = wpIdx; lock.count = 0 }
        if (lock.count < SCROLL_THRESHOLD) {
          lock.count += 1
          setScrollsLeft(SCROLL_THRESHOLD - lock.count)
          return
        }
      } else {
        scrollLock.current = { lockedWpIdx: -1, count: 0 }
      }
      sharedRefs.vel.current    += dy * 0.000016
      sharedRefs.targetT.current = -1
      sharedRefs.yaw.current    -= dx * 0.0022
      sharedRefs.autoYaw.current = true
    }
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => window.removeEventListener('wheel', onWheel)
  }, [getDisplayWpIdx])

  useEffect(() => {
    if (numWps < 2) return
    const maxT = numWps - 1
    const onKey = e => {
      let idx = -1
      if (e.key==='ArrowRight'||e.key==='ArrowDown') { e.preventDefault(); idx=Math.min(maxT,Math.floor(sharedRefs.pathT.current+1)) }
      else if (e.key==='ArrowLeft'||e.key==='ArrowUp') { e.preventDefault(); idx=Math.max(0,Math.ceil(sharedRefs.pathT.current-1)) }
      if (idx >= 0) {
        sharedRefs.targetT.current = idx
        sharedRefs.autoYaw.current = false
        const wp = sharedRefs.wpsRef.current[idx]
        if (wp) { sharedRefs.yaw.current=wp.yaw; sharedRefs.pitch.current=-0.04 }
        scrollLock.current = { lockedWpIdx:-1, count:0 }
        setScrollsLeft(SCROLL_THRESHOLD)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [numWps])

  useEffect(() => {
    const id = setInterval(() => {
      const t = sharedRefs.pathT.current
      const rounded = Math.round(t)
      const near = Math.abs(t - rounded) < 0.28

      const isHome = t < 0.5
      setAtHome(isHome)

      if (isHome) setActiveNav('home')
      else if (near && rounded in NAV_WP) {
        const k = Object.keys(NAV_WP).find(k => NAV_WP[k] === rounded)
        if (k) setActiveNav(k)
      }

      const wpIdx = getDisplayWpIdx(t)
      setCurrentWp(rounded)
      setActiveSection(wpIdx >= 0 ? SECTION_AT[wpIdx] : null)

      if (wpIdx < 0) {
        scrollLock.current = { lockedWpIdx:-1, count:0 }
        setScrollsLeft(SCROLL_THRESHOLD)
      } else if (scrollLock.current.lockedWpIdx !== wpIdx) {
        setScrollsLeft(SCROLL_THRESHOLD)
      } else {
        setScrollsLeft(Math.max(0, SCROLL_THRESHOLD - scrollLock.current.count))
      }
    }, 80)
    return () => clearInterval(id)
  }, [getDisplayWpIdx])

  // Waypoint arrive flash
  useEffect(() => {
    if (!ready) return
    if (prevWp.current === currentWp) return
    if (prevWp.current === -1) { prevWp.current = currentWp; return }
    prevWp.current = currentWp
    setWpFlash(true)
    const t = setTimeout(() => setWpFlash(false), 450)
    return () => clearTimeout(t)
  }, [currentWp, ready])

  const absorbed = SCROLL_THRESHOLD - scrollsLeft
  const fillerProgress = activeSection ? absorbed / SCROLL_THRESHOLD : 0

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Rajdhani:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { overflow: hidden; cursor: crosshair; }
        @keyframes scanLine {
          0% { background-position: -200% 0 }
          100% { background-position: 200% 0 }
        }
        @keyframes glowPulse {
          0%,100% { text-shadow: 0 0 30px rgba(0,245,255,0.6) }
          50% { text-shadow: 0 0 55px rgba(0,245,255,1), 0 0 80px rgba(0,245,255,0.4) }
        }
        @keyframes blinkDot {
          0%,100% { opacity: 1 }
          50% { opacity: 0.3 }
        }
        @keyframes scrollBounce {
          0%,100% { transform: translateY(0) }
          50% { transform: translateY(5px) }
        }
        @keyframes scrollWheel {
          0% { transform: translateY(0); opacity: 1 }
          100% { transform: translateY(6px); opacity: 0 }
        }
        @keyframes arrowDown {
          0%,100% { transform: translateY(0); opacity: 0.5 }
          50% { transform: translateY(5px); opacity: 1 }
        }
        @keyframes arrowUp {
          0%,100% { transform: translateY(0); opacity: 0.5 }
          50% { transform: translateY(-5px); opacity: 1 }
        }
        @keyframes siOrbit {
          from { transform: rotate(0deg) }
          to   { transform: rotate(360deg) }
        }
        @keyframes siOrbitReverse {
          from { transform: rotate(0deg) }
          to   { transform: rotate(-360deg) }
        }
        @keyframes siPulseGlow {
          0%,100% { transform: scale(1); opacity: 0.6 }
          50%     { transform: scale(1.4); opacity: 1 }
        }
        @keyframes siWheelDrop {
          0%   { transform: translateY(0px); opacity: 1 }
          60%  { transform: translateY(8px); opacity: 0 }
          61%  { transform: translateY(0px); opacity: 0 }
          100% { transform: translateY(0px); opacity: 1 }
        }
        @keyframes siDotBlink {
          0%,100% { opacity: 0.3; transform: scale(1) }
          50%     { opacity: 1;   transform: scale(1.5) }
        }
        @keyframes siScan {
          0%   { transform: translateY(-18px); opacity: 0 }
          20%  { opacity: 0.6 }
          80%  { opacity: 0.6 }
          100% { transform: translateY(18px); opacity: 0 }
        }
        @keyframes siSparkBlink {
          0%,100% { opacity: 0.2; transform: scale(0.6) }
          50%     { opacity: 1;   transform: scale(1.2) }
        }
        @keyframes siChevronUp {
          0%,100% { transform: rotate(-45deg) translateY(0px); opacity: 0.3 }
          50%     { transform: rotate(-45deg) translateY(-5px); opacity: 1 }
        }
        @keyframes siChevronDown {
          0%,100% { transform: rotate(45deg) translateY(0px); opacity: 0.3 }
          50%     { transform: rotate(45deg) translateY(5px); opacity: 1 }
        }
        @keyframes siRipple {
          0%   { transform: scale(0.4); opacity: 1 }
          100% { transform: scale(2.8); opacity: 0 }
        }
        @keyframes siReveal {
          from { opacity: 0; transform: translateY(4px) }
          to   { opacity: 1; transform: translateY(0px) }
        }
        @keyframes siWheelFwd {
          0%   { transform: translateY(0px) scaleY(1); opacity: 1 }
          40%  { transform: translateY(10px) scaleY(0.5); opacity: 0.2 }
          41%  { transform: translateY(-4px) scaleY(1.3); opacity: 0 }
          70%  { transform: translateY(0px) scaleY(1); opacity: 1 }
          100% { transform: translateY(0px) scaleY(1); opacity: 1 }
        }
        @keyframes siWheelBck {
          0%   { transform: translateY(0px) scaleY(1); opacity: 1 }
          40%  { transform: translateY(-10px) scaleY(0.5); opacity: 0.2 }
          41%  { transform: translateY(4px) scaleY(1.3); opacity: 0 }
          70%  { transform: translateY(0px) scaleY(1); opacity: 1 }
          100% { transform: translateY(0px) scaleY(1); opacity: 1 }
        }
        @keyframes revealUp {
          from { opacity: 0; transform: translateY(14px) }
          to { opacity: 1; transform: translateY(0) }
        }
        @keyframes titleFlicker {
          0%,96%,100% { opacity: 1 }
          97% { opacity: 0.85 }
          98% { opacity: 1 }
          99% { opacity: 0.9 }
        }
        @keyframes mobileMenuOpen {
          from { opacity:0; transform:translateY(-8px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes termSlideIn {
          from { transform: translateX(-100%); opacity: 0; }
          to   { transform: translateX(0);     opacity: 1; }
        }
        @keyframes qOut {
          from { transform: translateY(0);    opacity: 1; }
          to   { transform: translateY(-55px); opacity: 0; }
        }
        @keyframes qIn {
          from { transform: translateY(55px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        @keyframes gridPulse {
          0%,100% { opacity: 0.55 }
          50%     { opacity: 1 }
        }
        @keyframes panelOpen {
          from { opacity:0; transform:scale(0.96) translateY(14px); }
          to   { opacity:1; transform:scale(1)    translateY(0); }
        }
        @keyframes panelClose {
          from { opacity:1; transform:scale(1)    translateY(0); }
          to   { opacity:0; transform:scale(0.96) translateY(14px); }
        }
        @keyframes overlayOpen {
          from { opacity:0; backdrop-filter:blur(0px); }
          to   { opacity:1; backdrop-filter:blur(7px); }
        }
        @keyframes overlayClose {
          from { opacity:1; }
          to   { opacity:0; }
        }
        @keyframes scanSweep {
          0%   { top:-4px; opacity:1; }
          80%  { opacity:1; }
          100% { top:100%; opacity:0; }
        }
        @keyframes cornerPulse {
          0%,100% { opacity:0.5; }
          50%     { opacity:1; box-shadow:0 0 20px rgba(0,245,255,0.55); }
        }
        @keyframes dotBlink {
          0%,100% { opacity:1; transform:scale(1); }
          50%     { opacity:0.25; transform:scale(0.55); }
        }
        @keyframes topBarScan {
          0%   { background-position:150% 0; }
          100% { background-position:-150% 0; }
        }
        @keyframes termPulse {
          0%,100% { box-shadow:0 0 18px rgba(0,245,255,0.15), inset 0 1px 0 rgba(255,255,255,0.04); }
          50%     { box-shadow:0 0 30px rgba(0,245,255,0.28), inset 0 1px 0 rgba(255,255,255,0.07); }
        }
        @keyframes wpArrivePulse {
          0%   { opacity: 1; transform: scale(0.85); }
          100% { opacity: 0; transform: scale(1.25); }
        }
        ::-webkit-scrollbar { width: 4px }
        ::-webkit-scrollbar-thumb { background: rgba(0,245,255,0.25); border-radius: 4px }
        ::-webkit-scrollbar-track { background: transparent }
      `}</style>

      {/* Loading screen */}
      {loaderVisible && <LoadingScreen fading={loaderFading} />}

      {/* Navigation */}
      <Navbar activeSection={activeNav} onNav={navigateTo} />

      {/* Waypoint arrive pulse */}
      {wpFlash && (
        <div
          key={currentWp}
          style={{
            position:'fixed', inset:0, zIndex:95, pointerEvents:'none',
            background:'radial-gradient(circle at 50% 60%, rgba(0,245,255,0.1) 0%, transparent 65%)',
            animation:'wpArrivePulse 0.45s ease-out forwards',
          }}
        />
      )}

      {/* Section progress filler bar */}
      {activeSection && <FillerBar progress={fillerProgress} />}

      {/* Home panel (waypoint 0) */}
      <HomePanel
        visible={atHome && !loaderVisible}
        onEnter={() => navigateTo('about')}
        onJumpToNasa={() => navigateToWaypoint(8)}
      />

      {/* Section overlay panels (waypoints 1–11) */}
      <SectionPanel
        section={activeSection}
        visible={!!activeSection}
        scrollsLeft={scrollsLeft}
      />

      {/* Coding terminal overlay (left half) */}
      <CodingTerminal open={termOpen} onSolve={navigateToWaypoint} />

      {/* Split divider + close button */}
      {termOpen && (
        <div style={{
          position:'fixed', top:0, left:'50vw', zIndex:201,
          width:'0', height:'100vh',
        }}>
          <button
            onClick={()=>setTermOpen(false)}
            title="Close terminal"
            style={{
              position:'absolute', top:'20px', left:'-18px',
              width:'36px', height:'36px', borderRadius:'50%',
              background:'#0d1117',
              border:'1px solid rgba(0,245,255,0.5)',
              color:'rgba(0,245,255,0.8)',
              fontSize:'14px', cursor:'pointer',
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:'0 0 20px rgba(0,245,255,0.2)',
              transition:'all 0.2s',
              zIndex:202,
            }}
            onMouseEnter={e=>{e.currentTarget.style.background='rgba(0,245,255,0.15)';e.currentTarget.style.boxShadow='0 0 28px rgba(0,245,255,0.4)'}}
            onMouseLeave={e=>{e.currentTarget.style.background='#0d1117';e.currentTarget.style.boxShadow='0 0 20px rgba(0,245,255,0.2)'}}
          >✕</button>
        </div>
      )}

      {/* Terminal bar (shown when closed) */}
      {!termOpen && <TerminalBar onClick={()=>setTermOpen(true)} />}

      <Switch2DBar />
      <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, overflow:'hidden', background:'#030a0f', transform:'translateZ(0)', WebkitTransform:'translateZ(0)' }}>
        <CanvasErrorBoundary onFail={() => setReady(true)}>
          <Canvas
            camera={{ fov:65, near:1, far:9000000 }}
            gl={{ antialias:true }}
            style={{ width:'100%', height:'100%', display:'block' }}
            onCreated={({ gl }) => { gl.outputColorSpace = THREE.SRGBColorSpace }}
          >
            <color attach="background" args={['#030a12']} />
            <ambientLight intensity={1.4} />
            <directionalLight position={[2000,5000,3000]} intensity={1.8} />
            <hemisphereLight args={['#0a1a3a','#1a3010',0.55]} />
            <Suspense fallback={null}>
              <Scene sharedRefs={sharedRefs} onReady={n => { setNumWps(n); setReady(true) }} />
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
        <ScrollIndicator visible={true} sharedRefs={sharedRefs} />
      </div>
      <WaypointHUD
        currentWp={currentWp}
        numWps={numWps}
        visible={!loaderVisible && numWps > 0}
      />
    </>
  )
}
