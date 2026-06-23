import { Canvas, useThree, useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useRef, useEffect, useState, Suspense, useCallback, Component } from 'react'
import * as THREE from 'three'

class CanvasErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() {}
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

// Nav sections → waypoint index
const NAV_WP = { home:0, schedule:1, activities:2, sponsors:3, gallery:4, contact:11 }

// Section panels shown at these waypoint indices
const SECTION_AT = {
  1: 'schedule',
  2: 'activities',
  3: 'sponsors',
  4: 'gallery',
  5: 'gallery2',
  6: 'gallery3',
  11: 'contact',
}

// How many scrolls to fill before advancing
const SCROLL_THRESHOLD = 3

// ─── Target date for countdown (change as needed) ─────────────────────────
const EVENT_DATE = new Date('2026-05-18T00:00:00')

function useWindowWidth() {
  const [w, setW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024)
  useEffect(() => {
    const h = () => setW(window.innerWidth)
    window.addEventListener('resize', h)
    return () => window.removeEventListener('resize', h)
  }, [])
  return w
}

function useCountdown() {
  const [time, setTime] = useState({ d:0, h:0, m:0, s:0 })
  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, EVENT_DATE - Date.now())
      const d = Math.floor(diff/86400000)
      const h = Math.floor((diff%86400000)/3600000)
      const m = Math.floor((diff%3600000)/60000)
      const s = Math.floor((diff%60000)/1000)
      setTime({d,h,m,s})
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return time
}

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
  const [dots, setDots] = useState('')
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const dotInterval = setInterval(() => {
      setDots(d => d.length >= 3 ? '' : d + '.')
    }, 400)
    const progInterval = setInterval(() => {
      setProgress(p => p >= 95 ? 95 : p + Math.random() * 8)
    }, 300)
    return () => { clearInterval(dotInterval); clearInterval(progInterval) }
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
    }}>

      {/* Logo / title */}
      <div style={{
        color:'rgba(0,245,255,0.5)', fontSize:'0.6rem',
        letterSpacing:'0.4em', marginBottom:'16px',
        animation:'blinkDot 1.5s ease-in-out infinite',
      }}></div>

      <div style={{
        fontSize:'clamp(2.2rem,6vw,4rem)', fontWeight:900,
        color:'#ffffff', letterSpacing:'0.08em',
        textShadow:'0 0 40px rgba(255,255,255,0.15)',
        lineHeight:1,
      }}></div>
      <div style={{
        fontSize:'clamp(2.2rem,6vw,4rem)', fontWeight:900,
        letterSpacing:'0.08em', lineHeight:1,
        background:'linear-gradient(90deg,#ff0080,#ff6600)',
        WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
        filter:'drop-shadow(0 0 18px #ff008077)',
        marginBottom:'8px',
      }}></div>

      <div style={{
        color:'rgba(0,245,255,0.7)', fontSize:'0.58rem',
        letterSpacing:'0.3em', marginBottom:'48px',
      }}></div>


      <div style={{
        color:'rgba(0,245,255,0.5)', fontSize:'0.5rem',
        letterSpacing:'0.2em',
      }}></div>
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
  const links = ['','','','','','']
  const [menuOpen, setMenuOpen] = useState(false)
  const w = useWindowWidth()
  const isMobile = w <= 500

  const handleNav = (key) => { onNav(key); setMenuOpen(false) }

  return (
    <>
      <nav style={{
        position:'fixed', top:0, left:0, right:0, zIndex:200,
        display:'flex', alignItems:'center', justifyContent:'space-between',
        padding:'0 16px',
        height:'52px',
        background:'rgba(8,4,4,0.95)',
        borderBottom:'1px solid rgba(180,20,20,0.18)',
        backdropFilter:'blur(10px)',
      }}>
        {/* Logo */}
        <div style={{
          display:'flex', alignItems:'center', gap:'8px', cursor:'pointer',
        }} onClick={() => handleNav('home')}>
          <svg width='24' height='24' viewBox='0 0 28 28' fill='none'>
            <polygon points='14,2 26,24 2,24' fill='none' stroke='#cc1a1a' strokeWidth='2.2'/>
            <polygon points='14,7 22,21 6,21' fill='#cc1a1a' opacity='0.3'/>
          </svg>
          <span style={{
            color:'#ffffff', fontSize: isMobile ? '0.9rem' : '1.05rem', fontWeight:800,
            fontFamily:"'Rajdhani',sans-serif", letterSpacing:'0.22em',
            textTransform:'uppercase',
            textShadow:'0 0 12px rgba(200,30,30,0.4)',
          }}></span>
        </div>

        {/* Desktop links */}
        {!isMobile && (
          <div style={{display:'flex', alignItems:'center', gap:'2px'}}>
            {links.map((link, idx) => {
              const navKeys = ['home','schedule','activities','sponsors','gallery','contact']
              const key = navKeys[idx]
              const isActive = activeSection === key
              return (
                <button key={idx} onClick={() => handleNav(key)} style={{
                  background:'none',
                  border: isActive ? '1px solid rgba(220,50,50,0.55)' : '1px solid transparent',
                  borderRadius:'3px', cursor:'pointer', padding:'5px 16px',
                  color: isActive ? '#ffffff' : 'rgba(255,255,255,0.55)',
                  fontSize:'0.8rem', fontFamily:"'Rajdhani',sans-serif",
                  letterSpacing:'0.06em', fontWeight: isActive ? 600 : 400,
                  transition:'all 0.2s ease', whiteSpace:'nowrap',
                }}
                  onMouseEnter={e => { if (!isActive) e.currentTarget.style.color='rgba(255,255,255,0.85)' }}
                  onMouseLeave={e => { if (!isActive) e.currentTarget.style.color='rgba(255,255,255,0.55)' }}
                >{link}</button>
              )
            })}
          </div>
        )}

      <div style={{display:'flex', flexDirection:'column', gap:'5px', alignItems:'stretch'}}>
        <button style={{
          background:'transparent',
          border:'1px solid rgba(200,40,40,0.6)',
          borderRadius:'3px', padding:'5px 18px',
          color:'rgba(255,255,255,0.85)', fontSize:'0.72rem',
          fontFamily:"'Rajdhani',sans-serif", letterSpacing:'0.1em', fontWeight:600,
          cursor:'pointer',
          display:'flex', alignItems:'center', justifyContent:'center', gap:'6px',
          transition:'all 0.2s ease',
        }}
          onMouseEnter={e=>{e.currentTarget.style.background='rgba(200,40,40,0.15)';e.currentTarget.style.borderColor='rgba(200,40,40,0.9)'}}
          onMouseLeave={e=>{e.currentTarget.style.background='transparent';e.currentTarget.style.borderColor='rgba(200,40,40,0.6)'}}
          onClick={() => onNav('schedule')}
        >
          
          <svg width='9' height='9' viewBox='0 0 10 10' fill='none'>
            <path d='M2 8L8 2M8 2H3M8 2V7' stroke='rgba(255,255,255,0.7)' strokeWidth='1.4' strokeLinecap='round'/>
          </svg>
        </button>

      </div>

      {/* Mobile hamburger */}
      {isMobile && (
        <button
          onClick={()=>setMenuOpen(m=>!m)}
          style={{
            background:'transparent',border:'none',cursor:'pointer',
            padding:'6px 8px',display:'flex',flexDirection:'column',
            gap:'5px',alignItems:'flex-end',flexShrink:0,
          }}
        >
          {[1,0.7,menuOpen?0:1].map((w,i)=>(
            <span key={i} style={{
              display:'block',height:'2px',borderRadius:'2px',
              background:menuOpen?'rgba(200,30,30,0.9)':'rgba(255,255,255,0.7)',
              width:`${w*18}px`,
              transition:'all 0.22s ease',
              transform: menuOpen ? (i===0?'translateY(7px) rotate(45deg)':i===2?'translateY(-7px) rotate(-45deg)':'scaleX(0)') : 'none',
            }}/>
          ))}
        </button>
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
function HomePanel({ visible, onEnter, time }) {
  const w = useWindowWidth()
  const isMobile = w <= 500

  if (isMobile) return (
    <div style={{
      position:'fixed', bottom:0, left:0, right:0, zIndex:100,
      pointerEvents: visible ? 'auto' : 'none',
      transition:'opacity 0.6s ease',
      opacity: visible ? 1 : 0,
      display:'flex', flexDirection:'column',
      padding:'12px 10px env(safe-area-inset-bottom, 10px)',
      background:'linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,0.88) 25%)',
      transform:'translateZ(0)',
      WebkitTransform:'translateZ(0)',
      willChange:'transform',
    }}>
      <div style={{
        color:'rgba(0,245,255,0.6)', fontSize:'0.38rem',
        fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.22em',
        marginBottom:'5px', textAlign:'center',
      }}></div>

      <div style={{
        fontFamily:"'Orbitron',sans-serif", fontWeight:900,
        fontSize:'0.85rem', lineHeight:1.0, color:'#ffffff',
        letterSpacing:'0.04em', textAlign:'center',
        textShadow:'0 0 30px rgba(255,255,255,0.2)',
        animation:'titleFlicker 6s ease-in-out infinite',
      }}></div>

      <div style={{
        fontFamily:"'Orbitron',sans-serif", fontWeight:900,
        fontSize:'0.75rem', lineHeight:1.0, textAlign:'center',
        background:'linear-gradient(90deg,#ff0080,#ff6600)',
        WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
        filter:'drop-shadow(0 0 16px #ff008088)',
        marginBottom:'6px',
      }}></div>

      <div style={{
        color:'rgba(0,245,255,0.8)', fontSize:'0.42rem',
        fontFamily:"'Orbitron',sans-serif", fontWeight:700,
        letterSpacing:'0.18em', marginBottom:'8px', textAlign:'center',
      }}></div>

      <CountdownBox time={time} isMobile={true}/>

      <div style={{display:'flex',gap:'8px',marginTop:'8px'}}>
        <button onClick={onEnter} style={{
          flex:1,
          background:'linear-gradient(135deg,#ff0080,#cc0066)',
          border:'none', borderRadius:'6px', padding:'5px 0',
          color:'#fff', fontSize:'0.42rem',
          fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.12em', fontWeight:700,
          cursor:'pointer', boxShadow:'0 0 20px rgba(255,0,128,0.4)',
        }}></button>
        <button style={{
          flex:1,
          background:'transparent', border:'1.5px solid rgba(0,245,255,0.4)',
          borderRadius:'6px', padding:'5px 0',
          color:'rgba(0,245,255,0.85)', fontSize:'0.42rem',
          fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.1em',
          cursor:'pointer',
        }}></button>
      </div>

      <div style={{display:'flex',justifyContent:'center',gap:'18px',marginTop:'8px'}}>
        {[['',''],['',''],['','']].map(([val,lbl],i)=>(
          <div key={i} style={{textAlign:'center'}}>
            <div style={{color:'#fff',fontSize:'0.6rem',fontWeight:800,fontFamily:"'Orbitron',sans-serif"}}>{val}</div>
            <div style={{color:'rgba(255,255,255,0.35)',fontSize:'0.3rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em'}}>{lbl}</div>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <div style={{
      position:'fixed', bottom:0, left:0, right:0, zIndex:100,
      pointerEvents: visible ? 'auto' : 'none',
      transition:'opacity 0.6s ease',
      opacity: visible ? 1 : 0,
      display:'flex', alignItems:'flex-end',
      padding:'20px 40px 32px',
      background: visible ? 'linear-gradient(0deg,rgba(0,0,0,0.85) 0%,rgba(0,0,0,0.4) 70%,transparent 100%)' : 'transparent',
      transform:'translateZ(0)',
      WebkitTransform:'translateZ(0)',
      willChange:'transform',
    }}>
      <div style={{flex:1, maxWidth:'520px'}}>
        <div style={{
          color:'rgba(0,245,255,0.7)', fontSize:'0.65rem',
          fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.32em',
          marginBottom:'14px', display:'flex', alignItems:'center', gap:'10px',
        }}>
          <span style={{display:'inline-block',width:'40px',height:'1px',background:'rgba(0,245,255,0.5)'}}/>
          
          <span style={{display:'inline-block',width:'40px',height:'1px',background:'rgba(0,245,255,0.5)'}}/>
        </div>

        <div style={{
          fontFamily:"'Orbitron',sans-serif", fontWeight:900,
          fontSize:'clamp(2.8rem,5vw,4.8rem)',
          lineHeight:1.0, color:'#ffffff', letterSpacing:'0.04em',
          textShadow:'0 0 40px rgba(255,255,255,0.2)', marginBottom:'2px',
          animation:'titleFlicker 6s ease-in-out infinite',
        }}></div>

        <div style={{
          fontFamily:"'Orbitron',sans-serif", fontWeight:900,
          fontSize:'clamp(2.4rem,4.5vw,4.2rem)',
          lineHeight:1.0, background:'linear-gradient(90deg,#ff0080,#ff6600)',
          WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
          letterSpacing:'0.04em', marginBottom:'18px',
          filter:'drop-shadow(0 0 20px #ff008088)',
        }}></div>

        <div style={{
          color:'rgba(0,245,255,0.9)', fontSize:'0.85rem',
          fontFamily:"'Orbitron',sans-serif", fontWeight:700,
          letterSpacing:'0.26em', marginBottom:'20px',
          textShadow:'0 0 16px #00f5ff66',
        }}></div>

        <p style={{
          color:'rgba(255,255,255,0.6)', fontSize:'0.9rem', lineHeight:1.75,
          maxWidth:'420px', marginBottom:'32px', fontFamily:"'Rajdhani',sans-serif",
        }}>
        </p>

        <div style={{display:'flex',gap:'14px',flexWrap:'wrap',marginBottom:'40px'}}>
          <button onClick={onEnter} style={{
            background:'linear-gradient(135deg,#ff0080,#cc0066)',
            border:'none', borderRadius:'6px', padding:'13px 28px',
            color:'#fff', fontSize:'0.72rem',
            fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em', fontWeight:700,
            cursor:'pointer', boxShadow:'0 0 28px rgba(255,0,128,0.45)',
            display:'flex', alignItems:'center', gap:'8px', transition:'all 0.25s ease',
          }}
            onMouseEnter={e=>{e.currentTarget.style.boxShadow='0 0 48px rgba(255,0,128,0.7)'}}
            onMouseLeave={e=>{e.currentTarget.style.boxShadow='0 0 28px rgba(255,0,128,0.45)'}}
          >
            <span style={{fontSize:'1rem'}}></span>
          </button>
          <button style={{
            background:'transparent', border:'1.5px solid rgba(0,245,255,0.45)',
            borderRadius:'6px', padding:'13px 28px',
            color:'rgba(0,245,255,0.85)', fontSize:'0.72rem',
            fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.18em',
            cursor:'pointer', transition:'all 0.25s ease',
          }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.9)';e.currentTarget.style.color='#00f5ff'}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.45)';e.currentTarget.style.color='rgba(0,245,255,0.85)'}}
          ></button>
        </div>

        <div style={{display:'flex',gap:'32px'}}>
          {[['',''],['',''],['','']].map(([val,lbl],i)=>(
            <div key={i}>
              <div style={{color:'#ffffff',fontSize:'1.6rem',fontWeight:800,fontFamily:"'Orbitron',sans-serif",textShadow:'0 0 20px rgba(255,255,255,0.3)'}}>{val}</div>
              <div style={{color:'rgba(255,255,255,0.35)',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.18em'}}>{lbl}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{display:'flex',flexDirection:'column',gap:'16px',alignItems:'flex-end',marginLeft:'auto'}}>
        <CountdownBox time={time} isMobile={false}/>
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
    schedule: <ScheduleContent />,
    activities: <ActivitiesContent />,
    sponsors: <SponsorsContent />,
    gallery: <GalleryContent />,
    gallery2: <Gallery2Content />,
    gallery3: <Gallery3Content />,
    contact: <ContactContent />,
  }

  const titles = {
    schedule: { tag:'COMBAT LOG', title:'SCHEDULE' },
    activities: { tag:'COMBAT DOMAINS', title:'ACTIVITIES' },
    sponsors: { tag:'STRATEGIC ALLIES', title:'SPONSORS' },
    gallery: { tag:'SECTOR—01', title:'CRIMSON STAGE 2025' },
    gallery2: { tag:'SECTOR—02', title:'NON-COMBAT OPERATIONS' },
    gallery3: { tag:'SECTOR—03', title:'FINAL DOMAIN' },
    contact: { tag:'COMMUNICATIONS', title:'CONTACT US' },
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
              color:'rgba(0,245,255,0.55)', fontSize:'0.46rem',
              fontFamily:"'Orbitron',sans-serif", letterSpacing: isMobile ? '0.2em' : '0.38em',
              marginBottom: isMobile ? '4px' : '8px', display:'flex', alignItems:'center', gap:'8px',
            }}>
              {!isMobile && <span style={{display:'inline-block',width:'28px',height:'1px',background:'rgba(0,245,255,0.45)'}}/>}
              
              {!isMobile && <span style={{display:'inline-block',width:'28px',height:'1px',background:'rgba(0,245,255,0.45)'}}/>}
            </div>
            <h2 style={{
              color:'#00f5ff', margin:0,
              fontSize: isMobile ? '0.8rem' : 'clamp(1.7rem,3.2vw,2.5rem)',
              fontWeight:900,
              fontFamily:"'Orbitron',sans-serif",
              letterSpacing:'0.1em',
              animation:'titleGlitch 8s ease-in-out infinite',
            }}></h2>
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
          }}></span>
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

// ─── Schedule Content ────────────────────────────────────────────────────────
function ScheduleContent() {
  const [day, setDay] = useState(0)
  const days = ['','','']
  const events = [
    [
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
    ],
    [
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
    ],
    [
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
      { time:'', title:'', desc:'', num:'', venue:'', seats:'' },
    ],
  ]
  return (
    <div>
      <div style={{display:'flex',gap:'8px',marginBottom:'16px'}}>
        {days.map((d,i)=>(
          <button key={i} onClick={()=>setDay(i)} style={{
            background: day===i ? 'rgba(255,0,128,0.15)' : 'transparent',
            border: day===i ? '1.5px solid rgba(255,0,128,0.6)' : '1.5px solid rgba(0,245,255,0.2)',
            borderRadius:'4px', padding:'6px 16px',
            color: day===i ? '#ff0080' : 'rgba(255,255,255,0.45)',
            fontSize:'0.58rem', fontFamily:"'Orbitron',sans-serif", letterSpacing:'0.14em',
            cursor:'pointer',
            boxShadow: day===i ? '0 0 16px rgba(255,0,128,0.25)' : 'none',
            transition:'all 0.25s ease',
          }}>◈ {d}</button>
        ))}
      </div>
      <div style={{display:'flex',gap:'10px',flexDirection:'column'}}>
        {events[day].map((ev,i)=>(
          <div key={i} style={{
            display:'flex', gap:'14px', alignItems:'flex-start',
            padding:'12px 14px',
            border:'1px solid rgba(0,245,255,0.12)',
            borderRadius:'4px',
            background: i%2===0 ? 'rgba(0,245,255,0.03)' : 'rgba(255,0,128,0.03)',
            animation:`revealUp 0.4s ${i*0.08}s both`,
            position:'relative',
          }}>
            <div style={{
              width:'36px',height:'36px',borderRadius:'4px',flexShrink:0,
              background:'rgba(0,245,255,0.08)',
              border:'1px solid rgba(0,245,255,0.25)',
              display:'flex',alignItems:'center',justifyContent:'center',
              color:'rgba(0,245,255,0.7)',fontSize:'0.7rem',
              fontFamily:"'Orbitron',sans-serif",fontWeight:700,
            }}>{ev.num}</div>
            <div style={{flex:1}}>
              <div style={{display:'flex',alignItems:'center',gap:'12px',marginBottom:'3px'}}>
                <span style={{color:'rgba(0,245,255,0.5)',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}></span>
              </div>
              <div style={{color:'#ffffff',fontSize:'0.95rem',fontFamily:"'Rajdhani',sans-serif",fontWeight:700,letterSpacing:'0.04em',marginBottom:'3px',textTransform:'uppercase'}}>{ev.title}</div>
              <div style={{color:'rgba(255,255,255,0.5)',fontSize:'0.75rem',fontFamily:"'Rajdhani',sans-serif",lineHeight:1.4,marginBottom:'6px'}}>{ev.desc}</div>
              <div style={{display:'flex',gap:'14px'}}>
                <span style={{color:'rgba(0,245,255,0.45)',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em'}}></span>
                <span style={{color:'rgba(255,0,128,0.45)',fontSize:'0.55rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em'}}></span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Activities Content ──────────────────────────────────────────────────────
function ActivitiesContent() {
  const pw = useWindowWidth()
  const m = pw <= 500
  const activities = [
    {
      sector:'RECON-01', tag:'TREASURE HUNT', num:'01',
      color:'#00f5ff', glow:'0,245,255',
      icon:(
        <svg width='36' height='36' viewBox='0 0 36 36' fill='none'>
          <circle cx='18' cy='18' r='16' stroke='#00f5ff' strokeWidth='1.5' opacity='0.4'/>
          <circle cx='18' cy='18' r='8' stroke='#00f5ff' strokeWidth='1.5'/>
          <line x1='18' y1='2' x2='18' y2='9' stroke='#00f5ff' strokeWidth='1.5'/>
          <line x1='18' y1='27' x2='18' y2='34' stroke='#00f5ff' strokeWidth='1.5'/>
          <line x1='2' y1='18' x2='9' y2='18' stroke='#00f5ff' strokeWidth='1.5'/>
          <line x1='27' y1='18' x2='34' y2='18' stroke='#00f5ff' strokeWidth='1.5'/>
          <circle cx='18' cy='18' r='3' fill='#00f5ff'/>
        </svg>
      ),
      name:'Hidden Protocol',
      desc:'Navigate a web of encoded clues across the arena. Decode, pursue, and outmaneuver rival squads in a high-stakes survival pursuit.',
      tags:['TEAMWORK','STRATEGY','DEDUCTION'],
    },
    {
      sector:'STAGE-02', tag:'CULTURAL FEST', num:'02',
      color:'#ff0080', glow:'255,0,128',
      icon:(
        <svg width='36' height='36' viewBox='0 0 36 36' fill='none'>
          <polygon points='18,3 22,14 34,14 25,21 28,33 18,26 8,33 11,21 2,14 14,14' stroke='#ff0080' strokeWidth='1.5' fill='none' opacity='0.5'/>
          <polygon points='18,8 21,16 29,16 23,21 25,29 18,24 11,29 13,21 7,16 15,16' fill='#ff0080' opacity='0.7'/>
        </svg>
      ),
      name:'Crimson Stage',
      desc:'Where performance becomes a weapon. Electrifying acts under crimson lights in the most intense cultural showdown of the year.',
      tags:['MUSIC','DANCE','DRAMA'],
    },
    {
      sector:'COMBAT-03', tag:'ESPORTS', num:'03',
      color:'#ffa500', glow:'255,165,0',
      icon:(
        <svg width='36' height='36' viewBox='0 0 36 36' fill='none'>
          <rect x='4' y='10' width='28' height='18' rx='4' stroke='#ffa500' strokeWidth='1.5'/>
          <line x1='12' y1='19' x2='18' y2='19' stroke='#ffa500' strokeWidth='1.5'/>
          <line x1='15' y1='16' x2='15' y2='22' stroke='#ffa500' strokeWidth='1.5'/>
          <circle cx='23' cy='17' r='1.5' fill='#ffa500'/>
          <circle cx='26' cy='20' r='1.5' fill='#ffa500'/>
          <line x1='12' y1='28' x2='10' y2='32' stroke='#ffa500' strokeWidth='1.5'/>
          <line x1='24' y1='28' x2='26' y2='32' stroke='#ffa500' strokeWidth='1.5'/>
          <line x1='9' y1='32' x2='27' y2='32' stroke='#ffa500' strokeWidth='1.5'/>
        </svg>
      ),
      name:'Digital Combat',
      desc:'Enter the digital battlefield. Only reflexes, strategy, and ruthless precision will determine the survivors in this ultimate gaming arena.',
      tags:['GAMING','ESPORTS','TOURNAMENTS'],
    },
  ]
  return (
    <div>
      <div style={{textAlign:'center',marginBottom:'24px'}}>
        <div style={{color:'rgba(0,245,255,0.5)',fontSize:'0.58rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.3em',marginBottom:'8px'}}>◈ COMBAT DOMAINS ◈</div>
        <p style={{color:'rgba(255,255,255,0.45)',fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif"}}>Each domain is a unique trial of skill, strategy, and survival. Choose your battlefield wisely.</p>
    { sector:'', tag:'', icon:'', name:'', desc:'', status:'' },
    { sector:'', tag:'', icon:'', name:'', desc:'', status:'' },
    { sector:'', tag:'', icon:'', name:'', desc:'', status:'' },
  ]
  return (
    <div>
      <div style={{textAlign:'center',marginBottom: m ? '8px' : '22px'}}>
        <div style={{color:'rgba(0,245,255,0.5)',fontSize: m ? '0.42rem' : '0.58rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.3em',marginBottom: m ? '4px' : '8px'}}></div>
        {!m && <p style={{color:'rgba(255,255,255,0.45)',fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif"}}></p>}
      </div>
      <div style={{display:'grid',gridTemplateColumns: m ? 'repeat(3,1fr)' : 'repeat(3,1fr)',gap: m ? '6px' : '16px'}}>
        {activities.map((a,i)=>(
          <div key={i} style={{
            padding:'20px 18px 18px', borderRadius:'8px',
            border:`1px solid rgba(${a.glow},0.18)`,
            background:`linear-gradient(160deg,rgba(0,8,18,0.95),rgba(0,4,12,0.85))`,
            padding: m ? '8px 6px' : '22px 18px', borderRadius:'4px',
            border:'1px solid rgba(0,245,255,0.15)',
            background:'linear-gradient(160deg,rgba(0,10,20,0.8),rgba(0,5,15,0.6))',
            position:'relative', overflow:'hidden',
            animation:`revealUp 0.45s ${i*0.12}s both`,
            transition:'all 0.3s ease',
            cursor:'default',
            display:'flex', flexDirection:'column',
          }}
            onMouseEnter={e=>{
              e.currentTarget.style.borderColor=`rgba(${a.glow},0.55)`;
              e.currentTarget.style.boxShadow=`0 0 28px rgba(${a.glow},0.14), 0 8px 32px rgba(0,0,0,0.5)`;
              e.currentTarget.style.transform='translateY(-4px)';
            }}
            onMouseLeave={e=>{
              e.currentTarget.style.borderColor=`rgba(${a.glow},0.18)`;
              e.currentTarget.style.boxShadow='none';
              e.currentTarget.style.transform='translateY(0)';
            }}
          >
            {/* Top accent */}
            <div style={{
              position:'absolute',top:0,left:0,right:0,height:'2px',
              background:`linear-gradient(90deg,transparent,${a.color},transparent)`,
            }}/>

            {/* Number + status */}
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'16px'}}>
              <span style={{
                color:`rgba(${a.glow},0.4)`,fontSize:'0.52rem',
                fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.14em',
              }}>{a.sector}</span>
              <div style={{display:'flex',alignItems:'center',gap:'5px',background:`rgba(${a.glow},0.08)`,border:`1px solid rgba(${a.glow},0.25)`,borderRadius:'20px',padding:'2px 8px'}}>
                <div style={{width:'5px',height:'5px',borderRadius:'50%',background:a.color,boxShadow:`0 0 6px ${a.color}`}}/>
                <span style={{color:a.color,fontSize:'0.44rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em'}}>ACTIVE</span>
              </div>
            </div>

            {/* Icon */}
            <div style={{marginBottom:'14px',filter:`drop-shadow(0 0 12px rgba(${a.glow},0.5))`}}>
              {a.icon}
            </div>

            {/* Tag */}
            <div style={{color:`rgba(${a.glow},0.6)`,fontSize:'0.5rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.16em',marginBottom:'6px'}}>{a.tag}</div>

            {/* Name */}
            <div style={{color:'#ffffff',fontSize:'1.1rem',fontFamily:"'Rajdhani',sans-serif",fontWeight:700,letterSpacing:'0.05em',marginBottom:'10px',textTransform:'uppercase'}}>{a.name}</div>

            {/* Desc */}
            <div style={{color:'rgba(255,255,255,0.48)',fontSize:'0.78rem',fontFamily:"'Rajdhani',sans-serif",lineHeight:1.55,marginBottom:'16px',flex:1}}>{a.desc}</div>

            {/* Sub-tags */}
            <div style={{display:'flex',gap:'5px',flexWrap:'wrap',marginBottom:'14px'}}>
              {a.tags.map((t,j)=>(
                <span key={j} style={{
                  color:`rgba(${a.glow},0.55)`,fontSize:'0.44rem',
                  fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em',
                  border:`1px solid rgba(${a.glow},0.2)`,borderRadius:'3px',padding:'2px 6px',
                }}>{t}</span>
              ))}
            </div>

            {/* CTA */}
            <button style={{
              background:`rgba(${a.glow},0.06)`,
              border:`1px solid rgba(${a.glow},0.35)`,
              borderRadius:'5px',padding:'8px 12px',
              color:a.color,fontSize:'0.52rem',
              fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em',
              cursor:'pointer',width:'100%',
              transition:'all 0.2s ease',
              display:'flex',alignItems:'center',justifyContent:'center',gap:'6px',
            }}
              onMouseEnter={e=>{e.currentTarget.style.background=`rgba(${a.glow},0.15)`;e.currentTarget.style.boxShadow=`0 0 16px rgba(${a.glow},0.25)`}}
              onMouseLeave={e=>{e.currentTarget.style.background=`rgba(${a.glow},0.06)`;e.currentTarget.style.boxShadow='none'}}
            >ACCESS DOMAIN <span style={{fontSize:'0.8rem'}}>→</span></button>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom: m ? '4px' : '12px'}}>
              <span style={{color:'rgba(0,245,255,0.35)',fontSize: m ? '0.36rem' : '0.52rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.05em'}}></span>
              <span style={{
                color:'#00ff88', fontSize: m ? '0.32rem' : '0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.05em',
                border:'1px solid rgba(0,255,136,0.3)',borderRadius:'3px',padding: m ? '1px 3px' : '1px 5px',
              }}></span>
            </div>
            <div style={{fontSize: m ? '1rem' : '1.8rem',marginBottom: m ? '4px' : '10px',filter:'drop-shadow(0 0 10px rgba(0,245,255,0.6))'}}>{a.icon}</div>
            <div style={{color:'#ffffff',fontSize: m ? '0.6rem' : '1.1rem',fontFamily:"'Rajdhani',sans-serif",fontWeight:700,letterSpacing:'0.04em',marginBottom: m ? '3px' : '8px',textTransform:'uppercase'}}>{a.name}</div>
            <div style={{color:'rgba(255,255,255,0.5)',fontSize: m ? '0.5rem' : '0.8rem',fontFamily:"'Rajdhani',sans-serif",lineHeight:1.4,marginBottom: m ? '6px' : '18px',flex:1}}>{a.desc}</div>
            <button style={{
              background:'transparent',border:'1px solid rgba(0,245,255,0.3)',
              borderRadius:'3px',padding: m ? '3px 4px' : '6px 12px',
              color:'rgba(0,245,255,0.7)',fontSize: m ? '0.36rem' : '0.52rem',
              fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.08em',
              cursor:'pointer',width:'100%',
            }}></button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Sponsors Content ────────────────────────────────────────────────────────
function SponsorsContent() {
  const sponsors = [
    { tier:'TIER — ALPHA', name:'Sprite', bg:'linear-gradient(135deg,#008f44,#00a651,#00c45d)', text:'#ffffff', fontStyle:'italic', fontFamily:'Georgia,serif', accent:'#00ff88', glow:'0,200,80' },
    { tier:'TIER — ALPHA', name:'Coca-Cola', bg:'linear-gradient(135deg,#b5151c,#e61c24,#ff2832)', text:'#ffffff', fontStyle:'italic', fontFamily:'Georgia,serif', accent:'#ff5566', glow:'230,28,36' },
    { tier:'TIER — BRAVO', name:'Fanta', bg:'linear-gradient(135deg,#e05a00,#ff6b00,#ff8c2a)', text:'#ffffff', fontStyle:'normal', fontFamily:"'Orbitron',sans-serif", accent:'#ffa040', glow:'255,107,0' },
    { tier:'TIER — BRAVO', name:'Pepsi', bg:'linear-gradient(135deg,#00378a,#004b93,#0062bb)', text:'#ffffff', fontStyle:'normal', fontFamily:"'Orbitron',sans-serif", accent:'#4488ff', glow:'0,75,147' },
    { tier:'', name:'', bg:'#00a651', text:'#ffffff', fontStyle:'italic', fontFamily:'Georgia,serif', status:'' },
    { tier:'', name:'', bg:'#e61c24', text:'#ffffff', fontStyle:'italic', fontFamily:'Georgia,serif', status:'' },
    { tier:'', name:'', bg:'#ff6b00', text:'#ffffff', fontStyle:'normal', fontFamily:"'Orbitron',sans-serif", status:'' },
    { tier:'', name:'', bg:'#004b93', text:'#ffffff', fontStyle:'normal', fontFamily:"'Orbitron',sans-serif", status:'' },
  ]
  return (
    <div>
      <div style={{textAlign:'center',marginBottom:'28px'}}>
        <div style={{color:'rgba(0,245,255,0.5)',fontSize:'0.58rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.3em',marginBottom:'8px'}}></div>
        <p style={{color:'rgba(255,255,255,0.45)',fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif"}}></p>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:'16px'}}>
        {sponsors.map((sp,i)=>(
          <div key={i} style={{
            border:'1px solid rgba(255,255,255,0.1)',
            borderRadius:'8px',
            overflow:'hidden',
            animation:`revealUp 0.4s ${i*0.1}s both`,
            transition:'all 0.3s ease',
            background:'rgba(0,4,12,0.8)',
          }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor=`rgba(${sp.glow},0.5)`;e.currentTarget.style.boxShadow=`0 0 28px rgba(${sp.glow},0.18), 0 8px 32px rgba(0,0,0,0.5)`;e.currentTarget.style.transform='translateY(-3px)'}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(255,255,255,0.1)';e.currentTarget.style.boxShadow='none';e.currentTarget.style.transform='translateY(0)'}}
          >
            {/* Header */}
            <div style={{
              display:'flex',justifyContent:'space-between',alignItems:'center',
              padding:'7px 14px',
              background:'rgba(0,0,0,0.5)',
              borderBottom:'1px solid rgba(255,255,255,0.07)',
            }}>
              <span style={{color:'rgba(255,255,255,0.38)',fontSize:'0.5rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.14em'}}>{sp.tier}</span>
              <div style={{display:'flex',alignItems:'center',gap:'5px'}}>
                <div style={{width:'6px',height:'6px',borderRadius:'50%',background:'#00ff88',boxShadow:'0 0 6px #00ff8888'}}/>
                <span style={{color:'#00ff88',fontSize:'0.44rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}>ALLIED</span>
              </div>
              <span style={{color:'rgba(255,255,255,0.45)',fontSize:'0.5rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.14em'}}></span>
              <span style={{color:'#00ff88',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}></span>
            </div>

            {/* Brand area */}
            <div style={{
              padding:'32px 24px',
              background:sp.bg,
              display:'flex',alignItems:'center',justifyContent:'center',
              minHeight:'110px',
              position:'relative',overflow:'hidden',
            }}>
              {/* Subtle shine overlay */}
              <div style={{
                position:'absolute',top:0,left:'-30%',width:'60%',height:'100%',
                background:'linear-gradient(90deg,transparent,rgba(255,255,255,0.12),transparent)',
                transform:'skewX(-18deg)',
              }}/>
              <span style={{
                color:sp.text, fontSize:'1.65rem', fontWeight:700,
                fontFamily:sp.fontFamily, fontStyle:sp.fontStyle,
                letterSpacing:'0.02em', position:'relative', zIndex:1,
                textShadow:'0 2px 12px rgba(0,0,0,0.35)',
              }}>{sp.name}</span>
            </div>

            {/* Footer */}
            <div style={{
              padding:'7px 14px',
              background:'rgba(0,0,0,0.5)',
              borderTop:'1px solid rgba(255,255,255,0.07)',
              display:'flex',justifyContent:'space-between',alignItems:'center',
            }}>
              <span style={{color:'rgba(255,255,255,0.35)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}>{sp.name.toUpperCase()} CORP</span>
              <span style={{color:`rgba(${sp.glow},0.7)`,fontSize:'0.44rem',fontFamily:"'Orbitron',sans-serif"}}>◈ CONFIRMED</span>
              <span style={{color:'rgba(255,255,255,0.4)',fontSize:'0.5rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}></span>
              <span style={{color:'rgba(255,0,128,0.6)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif"}}></span>
            </div>
          </div>
        ))}
      </div>

      {/* Alliance footer */}
      <div style={{marginTop:'20px',padding:'10px 18px',border:'1px solid rgba(0,245,255,0.1)',borderRadius:'5px',background:'rgba(0,245,255,0.03)',display:'flex',alignItems:'center',justifyContent:'center',gap:'12px'}}>
        <span style={{color:'rgba(0,245,255,0.35)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.18em'}}>◉</span>
        <span style={{color:'rgba(255,255,255,0.38)',fontSize:'0.7rem',fontFamily:"'Rajdhani',sans-serif",letterSpacing:'0.06em'}}>Interested in sponsoring Riviera Fest 2026? Contact the command units below.</span>
        <span style={{color:'rgba(0,245,255,0.35)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.18em'}}>◉</span>
      </div>
    </div>
  )
}

// ─── Gallery Image Grid (reusable) ───────────────────────────────────────────
function GalleryGrid({ images, subtitle }) {
  const [lightbox, setLightbox] = useState(null)
  const [rects, setRects] = useState({})
  const imgRefs = useRef({})

  const openLightbox = (i) => {
    const el = imgRefs.current[i]
    if (el) {
      const r = el.getBoundingClientRect()
      setRects(prev => ({ ...prev, [i]: r }))
    }
    setLightbox(i)
  }

  return (
    <>
      <div style={{marginBottom:'10px'}}>
        <p style={{color:'rgba(255,255,255,0.5)',fontSize:'0.82rem',fontFamily:"'Rajdhani',sans-serif",lineHeight:1.5}}></p>
      </div>
      <div style={{
        display:'grid',
        gridTemplateColumns:'1fr 1fr',
        gridTemplateRows:'auto auto',
        gap:'8px',
        animation:'revealUp 0.4s 0s both',
      }}>
        {images.map((src, i) => (
          <div
            key={i}
            ref={el => imgRefs.current[i] = el}
            onClick={() => openLightbox(i)}
            style={{
              borderRadius:'4px', overflow:'hidden',
              border:'1px solid rgba(0,245,255,0.2)',
              cursor:'pointer',
              position:'relative',
              aspectRatio:'16/10',
              transition:'transform 0.2s ease, border-color 0.2s ease',
            }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.6)';e.currentTarget.style.transform='scale(1.02)'}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor='rgba(0,245,255,0.2)';e.currentTarget.style.transform='scale(1)'}}
          >
            <img src={src} alt={`img ${i}`} style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
            <div style={{
              position:'absolute',bottom:0,left:0,right:0,height:'40%',
              background:'linear-gradient(transparent,rgba(0,0,0,0.6))',
              pointerEvents:'none',
            }}/>
            <div style={{
              position:'absolute',top:'6px',left:'6px',
              background:'rgba(0,0,0,0.55)',border:'1px solid rgba(0,245,255,0.3)',
              borderRadius:'3px',padding:'1px 6px',
              color:'rgba(0,245,255,0.7)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",
            }}></div>
          </div>
        ))}
      </div>

      {lightbox !== null && (
        <div
          onClick={()=>setLightbox(null)}
          style={{
            position:'fixed',inset:0,zIndex:500,
            background:'rgba(0,0,0,0.88)',
            display:'flex',alignItems:'center',justifyContent:'center',
            animation:'revealUp 0.25s ease both',
            cursor:'zoom-out',
          }}
        >
          <div style={{position:'relative',maxWidth:'88vw',maxHeight:'82vh'}}>
            <img
              src={images[lightbox]}
              alt='expanded'
              style={{
                maxWidth:'100%',maxHeight:'82vh',
                objectFit:'contain',
                borderRadius:'6px',
                border:'1.5px solid rgba(0,245,255,0.4)',
                boxShadow:'0 0 60px rgba(0,245,255,0.15)',
                display:'block',
              }}
            />
            <button
              onClick={e=>{e.stopPropagation();setLightbox(null)}}
              style={{
                position:'absolute',top:'-14px',right:'-14px',
                width:'28px',height:'28px',borderRadius:'50%',
                background:'rgba(0,10,20,0.9)',border:'1px solid rgba(0,245,255,0.4)',
                color:'rgba(0,245,255,0.8)',fontSize:'0.8rem',cursor:'pointer',
                display:'flex',alignItems:'center',justifyContent:'center',
              }}
            >✕</button>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Gallery Content (Sector 1) ───────────────────────────────────────────────
function GalleryContent() {
  const images = [
    '/gallery/s1_1.jpg',
    '/gallery/s1_2.jpg',
    '/gallery/s1_3.jpg',
    '/gallery/s1_4.jpg',
  ]
  return (
    <GalleryGrid
      images={images}
      subtitle=""
    />
  )
}

// ─── Gallery2 Content (Sector 2) ─────────────────────────────────────────────
function Gallery2Content() {
  const images = [
    '/gallery/s2_1.jpg',
    '/gallery/s2_2.jpg',
    '/gallery/s2_3.jpg',
    '/gallery/s2_4.jpg',
  ]
  return (
    <GalleryGrid
      images={images}
      subtitle=""
    />
  )
}

// ─── Gallery3 Content (Sector 3) ─────────────────────────────────────────────
function Gallery3Content() {
  const images = [
    '/gallery/s3_1.jpg',
    '/gallery/s3_2.jpg',
    '/gallery/s3_3.jpg',
    '/gallery/s3_4.jpg',
  ]
  return (
    <GalleryGrid
      images={images}
      subtitle=""
    />
  )
}

// ─── Contact Content ─────────────────────────────────────────────────────────
function ContactContent() {
  const people = [
    { name:'HARSHITA', role:'Event Coordinator', phone:'7209593922', photo:'/contact/harshita.jpg', color:'#00f5ff' },
    { name:'BIBHUTI BISHAL', role:'Technical Lead', phone:'6201371315', photo:'/contact/bibhuti.jpg', color:'#ff0080' },
    { name:'', phone:'', photo:'/contact/harshita.jpg' },
    { name:'', phone:'', photo:'/contact/bibhuti.jpg' },
  ]
  return (
    <div>
      <div style={{textAlign:'center',marginBottom:'28px'}}>
        <div style={{color:'rgba(0,245,255,0.5)',fontSize:'0.58rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.3em',marginBottom:'8px'}}>◈ COMMAND UNITS ◈</div>
        <p style={{color:'rgba(255,255,255,0.45)',fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif"}}>Direct line to the commanders. Reach out for queries, registrations & collabs.</p>
        <div style={{color:'rgba(0,245,255,0.5)',fontSize:'0.58rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.3em',marginBottom:'8px'}}></div>
        <p style={{color:'rgba(255,255,255,0.45)',fontSize:'0.85rem',fontFamily:"'Rajdhani',sans-serif"}}></p>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:'24px',maxWidth:'600px',margin:'0 auto'}}>
        {people.map((p,i)=>(
          <div key={i} style={{
            border:`1.5px solid rgba(${p.color==='#00f5ff'?'0,245,255':'255,0,128'},0.22)`,
            borderRadius:'10px', overflow:'hidden',
            background:'linear-gradient(160deg,rgba(0,10,20,0.95),rgba(0,5,15,0.85))',
            animation:`revealUp 0.4s ${i*0.18}s both`,
            transition:'all 0.3s ease',
            position:'relative',
          }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor=p.color+'99';e.currentTarget.style.boxShadow=`0 0 32px ${p.color}22, 0 8px 40px rgba(0,0,0,0.5)`;e.currentTarget.style.transform='translateY(-3px)'}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor=p.color+'38';e.currentTarget.style.boxShadow='none';e.currentTarget.style.transform='translateY(0)'}}
          >
            {/* Top color strip */}
            <div style={{height:'3px',background:`linear-gradient(90deg,transparent,${p.color},transparent)`}}/>

            {/* Photo */}
            <div style={{position:'relative',paddingTop:'90%',overflow:'hidden',background:'rgba(0,15,30,0.8)'}}>
              <img src={p.photo} alt={p.name} style={{
                position:'absolute',top:0,left:0,
                width:'100%',height:'100%',
                objectFit:'cover',objectPosition:'center top',
                display:'block',
              }}/>
              <div style={{position:'absolute',inset:0,background:`linear-gradient(transparent 55%,rgba(0,0,0,0.65))`}}/>
              {/* Active dot */}
              <div style={{
                position:'absolute',top:'10px',right:'10px',
                display:'flex',alignItems:'center',gap:'5px',
                background:'rgba(0,0,0,0.55)',borderRadius:'20px',padding:'3px 8px 3px 6px',
                border:`1px solid rgba(0,255,136,0.3)`,
              }}>
                <div style={{width:'7px',height:'7px',borderRadius:'50%',background:'#00ff88',boxShadow:'0 0 8px #00ff88'}}/>
                <span style={{color:'#00ff88',fontSize:'0.44rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em'}}>ONLINE</span>
              </div>
              {/* Role badge */}
              <div style={{
                position:'absolute',bottom:'10px',left:'10px',right:'10px',
                background:'rgba(0,0,0,0.7)',borderRadius:'4px',padding:'5px 10px',
                backdropFilter:'blur(6px)',
                border:`1px solid ${p.color}33`,
              }}>
                <span style={{color:`${p.color}cc`,fontSize:'0.52rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em'}}>{p.role.toUpperCase()}</span>
              </div>
            </div>

            {/* Info */}
            <div style={{padding:'14px 16px 18px',textAlign:'center'}}>
              <div style={{
                color:'#ffffff',fontSize:'1rem',
                fontFamily:"'Rajdhani',sans-serif",fontWeight:700,
                letterSpacing:'0.08em',marginBottom:'12px',
                textTransform:'uppercase',
                textShadow:`0 0 14px ${p.color}44`,
              }}>{p.name}</div>

              {/* Phone */}
              <a href={`tel:+91${p.phone}`} style={{
                display:'flex',alignItems:'center',justifyContent:'center',gap:'8px',
                border:`1px solid ${p.color}44`,
                borderRadius:'6px',padding:'9px 14px',
                background:`${p.color}08`,
                textDecoration:'none',
                transition:'all 0.2s ease',
                marginBottom:'8px',
                cursor:'pointer',
              }}
                onMouseEnter={e=>{e.currentTarget.style.background=`${p.color}18`;e.currentTarget.style.borderColor=`${p.color}88`}}
                onMouseLeave={e=>{e.currentTarget.style.background=`${p.color}08`;e.currentTarget.style.borderColor=`${p.color}44`}}
              >
                <svg width='13' height='13' viewBox='0 0 24 24' fill='none'>
                  <path d='M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z' fill={p.color} opacity='0.8'/>
                </svg>
                <span style={{
                  color:p.color,fontSize:'0.8rem',
                  fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.1em',fontWeight:600,
                }}>+91 {p.phone}</span>
              </a>

              {/* Copy hint */}
              <div style={{color:'rgba(255,255,255,0.22)',fontSize:'0.48rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.12em'}}>
                ◈ RIVIERA FEST 2026 — HIT HALDIA
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom info strip */}
      <div style={{marginTop:'28px',textAlign:'center',padding:'14px 24px',border:'1px solid rgba(0,245,255,0.1)',borderRadius:'6px',background:'rgba(0,245,255,0.03)'}}>
        <div style={{color:'rgba(0,245,255,0.4)',fontSize:'0.52rem',fontFamily:"'Orbitron',sans-serif",letterSpacing:'0.2em',marginBottom:'4px'}}>◉ VENUE</div>
        <div style={{color:'rgba(255,255,255,0.7)',fontSize:'0.82rem',fontFamily:"'Rajdhani',sans-serif",letterSpacing:'0.05em'}}>Haldia Institute of Technology, Haldia, West Bengal, India — 721657</div>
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
      <span style={{color:'rgba(0,245,255,0.5)',fontSize:'12px',fontFamily:"'JetBrains Mono',Consolas,monospace"}}>riviera@fest-2026:~$</span>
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
            riviera@fest-2026 — ~/challenges/q{String(currentQ+1).padStart(2,'0')}_{challenge.fn}.js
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
  const time = useCountdown()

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
        ::-webkit-scrollbar { width: 4px }
        ::-webkit-scrollbar-thumb { background: rgba(0,245,255,0.25); border-radius: 4px }
        ::-webkit-scrollbar-track { background: transparent }
      `}</style>

      {/* Terminal overlay (left half) */}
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
      <div style={{
        width: termOpen ? '50vw' : '100vw',
        height:'100vh', overflow:'hidden', background:'#030a0f', paddingTop:'38px',
        marginLeft: termOpen ? '50vw' : 0,
        transition:'width 0.38s cubic-bezier(0.22,1,0.36,1), margin-left 0.38s cubic-bezier(0.22,1,0.36,1)',
      }}>
      <div style={{ position:'fixed', top:0, left:0, right:0, bottom:0, overflow:'hidden', background:'#030a0f', transform:'translateZ(0)', WebkitTransform:'translateZ(0)' }}>
        <CanvasErrorBoundary>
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
    </>
  )
}
