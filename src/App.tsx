import { useState, useRef, useEffect } from 'react'
import { Play, Square, Settings, Type, AlignLeft, AlignCenter, AlignRight, FlipHorizontal, Plus, Trash2, Pause, Download, Maximize, FileText, X, Video, RefreshCw, Camera, Mic, Target, ArrowUp, ArrowDown, UploadCloud, Menu } from 'lucide-react'
import fixWebmDuration from 'fix-webm-duration'

type AppMode = 'setup' | 'countdown' | 'recording' | 'playback'

interface Script {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

interface PrompterSettings {
  fontSize: number;
  speed: number;
  mirror: boolean;
  align: 'left' | 'center' | 'right';
  maxWidth: number;
  showFocusGuide: boolean;
}

const DEFAULT_SETTINGS: PrompterSettings = {
  fontSize: 72,
  speed: 1.5,
  mirror: false,
  align: 'center',
  maxWidth: 80,
  showFocusGuide: true
}

function App() {
  const [mode, setMode] = useState<AppMode>('setup')
  
  // Script Management
  const [scripts, setScripts] = useState<Script[]>([])
  const [currentScriptId, setCurrentScriptId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  
  // Settings
  const [settings, setSettings] = useState<PrompterSettings>(DEFAULT_SETTINGS)
  const [showSettings, setShowSettings] = useState(false)
  const [showMobileMenu, setShowMobileMenu] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  
  // Device Selection
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [videoDeviceId, setVideoDeviceId] = useState<string>('')
  const [audioDeviceId, setAudioDeviceId] = useState<string>('')
  
  // Media State
  const [countdown, setCountdown] = useState(5)
  const [recordedVideoURL, setRecordedVideoURL] = useState<string | null>(null)
  
  // Refs
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const textContainerRef = useRef<HTMLDivElement>(null)
  
  // Animation Refs
  const animationRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)
  const scrollPosRef = useRef<number>(0)
  const recordingStartTimeRef = useRef<number>(0)
  
  const isPausedRef = useRef(isPaused)
  useEffect(() => { isPausedRef.current = isPaused }, [isPaused])
  
  const settingsRef = useRef(settings)
  useEffect(() => { settingsRef.current = settings }, [settings])

  // Hardware accelerated DOM manipulation for buttery smooth scrolling
  const updateScrollDOM = (pos: number) => {
    if (textContainerRef.current) {
      textContainerRef.current.style.transform = `translate3d(0, ${pos}px, 0)`
    }
  }

  // Load scripts on mount & fetch devices
  useEffect(() => {
    const saved = localStorage.getItem('teleprompter_scripts')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setScripts(parsed)
          if (parsed.length > 0) loadScript(parsed[0])
        }
      } catch (e) {}
    }
    
    const fetchDevices = async () => {
      try {
        // Request basic permission first so labels are visible
        const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        const allDevices = await navigator.mediaDevices.enumerateDevices()
        setDevices(allDevices)
        
        const videoInput = allDevices.find(d => d.kind === 'videoinput')
        const audioInput = allDevices.find(d => d.kind === 'audioinput')
        
        if (videoInput) setVideoDeviceId(videoInput.deviceId)
        if (audioInput) setAudioDeviceId(audioInput.deviceId)
          
        tempStream.getTracks().forEach(t => t.stop())
      } catch (e) {
        console.warn("Could not fetch devices initially. User may need to grant permissions.")
      }
    }
    fetchDevices()
  }, [])

  // Auto-save when typing stops
  useEffect(() => {
    const timer = setTimeout(() => saveScript(), 1000)
    return () => clearTimeout(timer)
  }, [title, content])

  const saveScript = () => {
    if (!title.trim() && !content.trim()) return
    let updatedScripts = [...scripts]
    let id = currentScriptId
    if (id) {
      const idx = updatedScripts.findIndex(s => s.id === id)
      if (idx !== -1) updatedScripts[idx] = { ...updatedScripts[idx], title: title || 'Untitled Script', content, updatedAt: Date.now() }
    } else {
      id = Date.now().toString()
      updatedScripts.unshift({ id, title: title || 'Untitled Script', content, updatedAt: Date.now() })
      setCurrentScriptId(id)
    }
    setScripts(updatedScripts)
    localStorage.setItem('teleprompter_scripts', JSON.stringify(updatedScripts))
  }

  const loadScript = (script: Script) => {
    setCurrentScriptId(script.id)
    setTitle(script.title)
    setContent(script.content)
  }

  const deleteScript = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = scripts.filter(s => s.id !== id)
    setScripts(updated)
    localStorage.setItem('teleprompter_scripts', JSON.stringify(updated))
    if (currentScriptId === id) {
      setCurrentScriptId(null)
      setTitle('')
      setContent('')
    }
  }
  
  const newScript = () => {
    setCurrentScriptId(null)
    setTitle('')
    setContent('')
  }

  // Camera handling
  useEffect(() => {
    if ((mode === 'countdown' || mode === 'recording') && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current
      }
    }
  }, [mode])

  const startCamera = async () => {
    try {
      const constraints: MediaStreamConstraints = {
        video: videoDeviceId ? { deviceId: { exact: videoDeviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } } : { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true
      }
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream
      return stream
    } catch (err) {
      console.error(err)
      alert("Could not access camera/microphone. Please ensure permissions are granted.")
      return null
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
  }

  const handleStart = async () => {
    if (!content.trim()) {
      alert("Please enter a script first.")
      return
    }
    saveScript()
    const stream = await startCamera()
    if (stream) {
      setMode('countdown')
      setCountdown(5)
      setShowSettings(false)
    }
  }

  // Countdown logic
  useEffect(() => {
    if (mode === 'countdown') {
      if (countdown > 0) {
        const timer = setTimeout(() => setCountdown(c => c - 1), 1000)
        return () => clearTimeout(timer)
      } else {
        startRecording()
      }
    }
  }, [mode, countdown])

  const startRecording = () => {
    setMode('recording')
    setIsPaused(false)
    
    // Start text lower so user has time to prepare
    scrollPosRef.current = window.innerHeight * 0.8
    updateScrollDOM(scrollPosRef.current)
    
    if (streamRef.current) {
      let mediaRecorder: MediaRecorder | null = null;
      try {
        let mimeType = 'video/webm;codecs=vp9,opus'
        if (typeof MediaRecorder.isTypeSupported === 'function') {
          if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = 'video/webm;codecs=vp8,opus'
          if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = 'video/webm'
          if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = 'video/mp4'
          if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = ''
        } else {
          mimeType = '' // fallback
        }
        
        const options = mimeType ? { mimeType, videoBitsPerSecond: 3000000 } : { videoBitsPerSecond: 3000000 }
        mediaRecorder = new MediaRecorder(streamRef.current, options)
      } catch (e) {
        console.warn("Failed with specific options, trying default MediaRecorder...", e)
        try {
          mediaRecorder = new MediaRecorder(streamRef.current)
        } catch (err) {
          console.error("MediaRecorder not supported:", err)
          alert("Your browser does not support video recording.")
          setMode('setup')
          return
        }
      }

      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      mediaRecorder.onstop = async () => {
        if (chunksRef.current.length > 0) {
          let type = mediaRecorderRef.current?.mimeType || 'video/webm'
          const blob = new Blob(chunksRef.current, { type })
          const duration = Date.now() - recordingStartTimeRef.current
          
          if (type.includes('webm')) {
             try {
                const fixedBlob = await fixWebmDuration(blob, duration, { logger: false })
                setRecordedVideoURL(URL.createObjectURL(fixedBlob))
             } catch (e) {
                console.error("Failed to fix webm duration:", e)
                setRecordedVideoURL(URL.createObjectURL(blob))
             }
          } else {
             setRecordedVideoURL(URL.createObjectURL(blob))
          }
        }
        setMode('playback')
      }

      try {
        mediaRecorder.start(1000) // capture chunks every 1s for stability
        recordingStartTimeRef.current = Date.now()
      } catch (err) {
        console.error("Failed to start recording:", err)
        alert("Failed to start recording. Please try restarting the app.")
        setMode('setup')
        return
      }
      
      // Start animation loop
      lastTimeRef.current = performance.now()
      
      const animateScroll = (time: number) => {
        const dt = time - lastTimeRef.current
        lastTimeRef.current = time
        
        if (!isPausedRef.current) {
          // Base speed of 100px per second, modified by user setting
          const pixelsToMove = (100 * settingsRef.current.speed) * (dt / 1000)
          scrollPosRef.current -= pixelsToMove
          updateScrollDOM(scrollPosRef.current)
        }
        
        animationRef.current = requestAnimationFrame(animateScroll)
      }
      
      animationRef.current = requestAnimationFrame(animateScroll)
    } else {
       setMode('setup')
       alert("Camera stream was lost. Please try again.")
    }
  }

  const stopRecording = () => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current)
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    } else {
      setMode('playback')
    }
    stopCamera()
  }

  const restartScroll = () => {
    scrollPosRef.current = window.innerHeight * 0.8
    updateScrollDOM(scrollPosRef.current)
  }

  const reset = () => {
    setMode('setup')
    setRecordedVideoURL(null)
    stopCamera()
  }

  // Keyboard shortcut for pause/play & speed adjustment
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;

      if (mode === 'recording') {
        if (e.code === 'Space') {
          e.preventDefault()
          setIsPaused(p => !p)
        } else if (e.code === 'ArrowUp') {
          e.preventDefault()
          setSettings(s => ({...s, speed: Math.min(5, parseFloat((s.speed + 0.1).toFixed(1))) }))
        } else if (e.code === 'ArrowDown') {
          e.preventDefault()
          setSettings(s => ({...s, speed: Math.max(0.1, parseFloat((s.speed - 0.1).toFixed(1))) }))
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode])

  // Drag and drop text files
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file && (file.type === 'text/plain' || file.name.endsWith('.txt'))) {
      const reader = new FileReader()
      reader.onload = (event) => {
        setContent(event.target?.result as string)
        setTitle(file.name.replace('.txt', ''))
      }
      reader.readAsText(file)
    }
  }


  // ============================
  // RENDER HELPERS
  // ============================

  // Stats calculation
  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  const readTimeSeconds = Math.round((wordCount / 150) * 60);
  const readTimeFormatted = `${Math.floor(readTimeSeconds / 60)}m ${readTimeSeconds % 60}s`;

  const videoDevices = devices.filter(d => d.kind === 'videoinput')
  const audioDevices = devices.filter(d => d.kind === 'audioinput')

  const renderSetup = () => (
    <div className="flex-1 flex overflow-hidden bg-[#050505] relative">
      
      {/* Mobile Menu Overlay */}
      {showMobileMenu && (
        <div 
          className="md:hidden fixed inset-0 bg-black/60 z-30 backdrop-blur-sm"
          onClick={() => setShowMobileMenu(false)}
        />
      )}

      {/* Sidebar - Premium Minimalist */}
      <div className={`
        fixed md:relative z-40 h-full w-80 flex flex-col bg-[#0A0A0A] border-r border-white/[0.05] shrink-0
        transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]
        ${showMobileMenu ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        <div className="p-6 flex items-center justify-between">
          <h2 className="text-xs font-bold tracking-widest uppercase text-neutral-500 flex items-center gap-2">
            <FileText className="w-4 h-4" /> My Scripts
          </h2>
          <div className="flex items-center gap-2">
            <button 
              onClick={newScript} 
              className="p-1.5 rounded-md hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button 
              className="md:hidden p-1.5 rounded-md hover:bg-white/10 text-neutral-400 hover:text-white transition-colors"
              onClick={() => setShowMobileMenu(false)}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-1.5 no-scrollbar">
          {scripts.map(s => (
            <div 
              key={s.id} 
              onClick={() => { loadScript(s); setShowMobileMenu(false); }}
              className={`p-4 rounded-xl cursor-pointer group transition-all duration-200 border ${
                currentScriptId === s.id 
                ? 'bg-blue-500/10 border-blue-500/30 text-blue-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]' 
                : 'bg-transparent border-transparent text-neutral-400 hover:bg-white/[0.03] hover:text-neutral-200'
              }`}
            >
              <div className="flex justify-between items-start mb-1.5">
                <h3 className={`font-medium truncate pr-4 ${currentScriptId === s.id ? 'text-blue-100' : 'text-neutral-200'}`}>
                  {s.title || 'Untitled'}
                </h3>
                <button 
                  onClick={(e) => deleteScript(s.id, e)}
                  className="opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs line-clamp-2 leading-relaxed opacity-60">
                {s.content || "No content..."}
              </p>
            </div>
          ))}
          {scripts.length === 0 && (
            <div className="text-center mt-10">
              <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-3">
                <FileText className="w-5 h-5 text-neutral-600" />
              </div>
              <p className="text-neutral-500 text-sm">No saved scripts.</p>
            </div>
          )}
        </div>
      </div>

      {/* Editor Main */}
      <div 
        className="flex-1 flex flex-col p-4 sm:p-8 lg:p-12 min-w-0 max-w-5xl mx-auto w-full relative h-full overflow-y-auto"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="flex flex-col gap-6 mb-6">
          <div className="flex items-center gap-3">
             <button 
               className="md:hidden p-2 -ml-2 text-neutral-400 hover:text-white"
               onClick={() => setShowMobileMenu(true)}
             >
               <Menu className="w-6 h-6" />
             </button>
             <input 
               type="text"
               className="flex-1 bg-transparent text-2xl sm:text-4xl font-black tracking-tight text-white focus:outline-none placeholder-neutral-800 transition min-w-0"
               placeholder="Script Title..."
               value={title}
               onChange={(e) => setTitle(e.target.value)}
             />
          </div>
          <button 
            onClick={handleStart}
            className="flex items-center justify-center gap-2 px-6 sm:px-8 py-3.5 sm:py-4 bg-white text-black hover:bg-neutral-200 font-bold rounded-full shadow-[0_0_40px_rgba(255,255,255,0.15)] transition-all transform active:scale-95 shrink-0 w-full sm:w-auto self-start"
          >
            <Video className="w-5 h-5" /> <span>Start Prompter</span>
          </button>
        </div>
        
        {/* Editor Stats Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 pb-4 mb-4 border-b border-white/5 text-sm text-neutral-500 font-medium">
           <div className="flex items-center gap-4 shrink-0">
             <span className="flex items-center gap-2">
               <FileText className="w-4 h-4" /> {wordCount} words
             </span>
             <span className="flex items-center gap-2">
               <Play className="w-4 h-4" /> {readTimeFormatted}
             </span>
           </div>
           
           <div className="flex-1 hidden sm:block"></div>

           {/* Hardware Selection */}
           <div className="flex flex-wrap items-center gap-2 sm:gap-4">
             <div className="flex-1 sm:flex-none flex items-center gap-2 bg-neutral-900 rounded-lg px-3 py-1.5 border border-white/5">
                <Camera className="w-4 h-4 text-neutral-400 shrink-0" />
                <select 
                  className="bg-transparent border-none text-xs text-neutral-300 focus:outline-none w-full sm:w-[150px] truncate"
                  value={videoDeviceId}
                  onChange={e => setVideoDeviceId(e.target.value)}
                >
                  {videoDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.substring(0,5)}`}</option>)}
                </select>
             </div>
             <div className="flex-1 sm:flex-none flex items-center gap-2 bg-neutral-900 rounded-lg px-3 py-1.5 border border-white/5">
                <Mic className="w-4 h-4 text-neutral-400 shrink-0" />
                <select 
                  className="bg-transparent border-none text-xs text-neutral-300 focus:outline-none w-full sm:w-[150px] truncate"
                  value={audioDeviceId}
                  onChange={e => setAudioDeviceId(e.target.value)}
                >
                  {audioDevices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label || `Mic ${d.deviceId.substring(0,5)}`}</option>)}
                </select>
             </div>
           </div>
        </div>

        <textarea 
          className="flex-1 w-full bg-transparent text-xl sm:text-2xl text-neutral-300 focus:outline-none resize-none no-scrollbar leading-[1.7] placeholder-neutral-800"
          placeholder="Start typing your script here... or drag & drop a .txt file"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </div>
    </div>
  )

  const renderPrompterSettings = () => (
    <div className={`absolute bottom-28 left-1/2 -translate-x-1/2 w-full max-w-[320px] bg-neutral-900/95 backdrop-blur-3xl border border-white/10 rounded-3xl p-6 shadow-2xl transition-all duration-300 z-50 ${showSettings ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-8 opacity-0 scale-95 pointer-events-none'}`}>
      <div className="flex justify-between items-center mb-6">
        <h3 className="font-bold text-sm text-white uppercase tracking-widest">Controls</h3>
        <button onClick={() => setShowSettings(false)} className="text-neutral-400 hover:text-white transition bg-white/5 hover:bg-white/10 rounded-full p-1">
          <X className="w-4 h-4" />
        </button>
      </div>
      
      {/* Scroll Speed */}
      <div className="mb-6">
        <div className="flex justify-between items-center text-xs text-neutral-400 mb-3">
          <span className="flex items-center gap-1.5"><Play className="w-3.5 h-3.5" /> Speed</span>
          <span className="text-neutral-200 font-semibold bg-white/10 px-2 py-0.5 rounded">{settings.speed}x</span>
        </div>
        <input 
          type="range" min="0.1" max="5" step="0.1" 
          value={settings.speed} 
          onChange={(e) => setSettings({...settings, speed: parseFloat(e.target.value)})}
          className="w-full accent-blue-500"
        />
        <div className="flex justify-between mt-1 px-1">
           <span className="text-[10px] text-neutral-500 flex items-center"><ArrowDown className="w-3 h-3 mr-1"/> Slower</span>
           <span className="text-[10px] text-neutral-500 flex items-center">Faster <ArrowUp className="w-3 h-3 ml-1"/></span>
        </div>
      </div>

      {/* Font Size */}
      <div className="mb-6">
        <div className="flex justify-between items-center text-xs text-neutral-400 mb-3">
          <span className="flex items-center gap-1.5"><Type className="w-3.5 h-3.5" /> Size</span>
          <span className="text-neutral-200 font-semibold">{settings.fontSize}px</span>
        </div>
        <input 
          type="range" min="24" max="160" step="4" 
          value={settings.fontSize} 
          onChange={(e) => setSettings({...settings, fontSize: parseInt(e.target.value)})}
          className="w-full accent-blue-500"
        />
      </div>

      {/* Max Width */}
      <div className="mb-6">
        <div className="flex justify-between items-center text-xs text-neutral-400 mb-3">
          <span className="flex items-center gap-1.5"><Maximize className="w-3.5 h-3.5" /> Width</span>
          <span className="text-neutral-200 font-semibold">{settings.maxWidth}%</span>
        </div>
        <input 
          type="range" min="30" max="100" step="5" 
          value={settings.maxWidth} 
          onChange={(e) => setSettings({...settings, maxWidth: parseInt(e.target.value)})}
          className="w-full accent-blue-500"
        />
      </div>

      {/* Alignment */}
      <div className="mb-6">
        <div className="flex bg-black/60 rounded-xl p-1 border border-white/5">
          {(['left', 'center', 'right'] as const).map(align => (
            <button 
              key={align}
              onClick={() => setSettings({...settings, align})}
              className={`flex-1 flex justify-center py-2.5 rounded-lg transition ${settings.align === align ? 'bg-blue-600 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              {align === 'left' && <AlignLeft className="w-4 h-4" />}
              {align === 'center' && <AlignCenter className="w-4 h-4" />}
              {align === 'right' && <AlignRight className="w-4 h-4" />}
            </button>
          ))}
        </div>
      </div>

      {/* Toggles */}
      <div className="space-y-2">
        <button 
          onClick={() => setSettings({...settings, showFocusGuide: !settings.showFocusGuide})}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl transition font-medium text-sm ${settings.showFocusGuide ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-white/5 text-neutral-300 hover:bg-white/10 border border-transparent'}`}
        >
          <Target className="w-4 h-4" /> Focus Guide
        </button>
        <button 
          onClick={() => setSettings({...settings, mirror: !settings.mirror})}
          className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl transition font-medium text-sm ${settings.mirror ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-white/5 text-neutral-300 hover:bg-white/10 border border-transparent'}`}
        >
          <FlipHorizontal className="w-4 h-4" /> Hardware Mirror
        </button>
      </div>
    </div>
  )

  return (
    <div className="h-screen w-screen bg-black text-white font-sans overflow-hidden flex flex-col antialiased selection:bg-blue-500/30">
      {mode === 'setup' && renderSetup()}

      {(mode === 'countdown' || mode === 'recording') && (
        <div className="relative flex-1 w-full h-full bg-black">
          {/* Mirrored Camera Feed */}
          <video 
            ref={videoRef} 
            autoPlay 
            muted 
            playsInline
            className="absolute inset-0 w-full h-full object-cover -scale-x-100"
          />
          
          {/* Top Recording Indicator */}
          {mode === 'recording' && (
            <div className="absolute top-8 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
              <div className="flex items-center gap-2.5 bg-black/50 backdrop-blur-2xl border border-white/10 px-5 py-2.5 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                <div className={`w-3 h-3 bg-red-500 rounded-full ${!isPaused ? 'animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.9)]' : ''}`}></div>
                <span className="font-bold text-xs tracking-[0.2em] uppercase text-white/90">
                  {isPaused ? 'Paused' : 'Recording'}
                </span>
              </div>
            </div>
          )}

          {renderPrompterSettings()}

          {/* Bottom Control Dock */}
          {mode === 'recording' && (
             <div className="absolute bottom-6 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 pointer-events-auto w-[90%] sm:w-auto max-w-sm">
               <div className="flex items-center justify-between sm:justify-center gap-2 bg-neutral-900/90 backdrop-blur-3xl border border-white/10 p-2.5 rounded-full shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                 <button 
                   onClick={() => setShowSettings(!showSettings)}
                   className={`p-3.5 rounded-full transition-all ${showSettings ? 'bg-white text-black' : 'text-neutral-400 hover:text-white hover:bg-white/10'}`}
                   title="Settings"
                 >
                   <Settings className="w-5 h-5" />
                 </button>
                 
                 <div className="w-px h-8 bg-white/10 mx-1 sm:mx-2"></div>
                 
                 <button 
                   onClick={() => setIsPaused(!isPaused)}
                   className="p-4 bg-white hover:bg-neutral-200 text-black rounded-full transition-all transform active:scale-95 shadow-[0_0_20px_rgba(255,255,255,0.2)] shrink-0"
                   title="Play/Pause (Spacebar)"
                 >
                   {isPaused ? <Play className="w-6 h-6 fill-current" /> : <Pause className="w-6 h-6 fill-current" />}
                 </button>
                 
                 <button 
                   onClick={() => { restartScroll(); setIsPaused(false); }}
                   className="p-3.5 bg-white/5 hover:bg-white/15 text-neutral-300 hover:text-white rounded-full transition-all shrink-0"
                   title="Restart scroll"
                 >
                   <RefreshCw className="w-5 h-5" />
                 </button>
                 
                 <div className="w-px h-8 bg-white/10 mx-1 sm:mx-2"></div>
                 
                 <button 
                   onClick={stopRecording}
                   className="p-3.5 bg-red-500/10 hover:bg-red-500 border border-transparent hover:border-red-400 text-red-500 hover:text-white rounded-full transition-all group shrink-0"
                   title="End Recording"
                 >
                   <Square className="w-5 h-5 fill-current" />
                 </button>
               </div>
             </div>
          )}

          {/* Countdown Overlay */}
          {mode === 'countdown' && (
            <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none bg-black/20 backdrop-blur-sm transition-all">
              <div className="flex items-center justify-center">
                <span className="text-[12rem] font-black text-white drop-shadow-[0_0_60px_rgba(0,0,0,0.8)] animate-pulse">
                  {countdown}
                </span>
              </div>
            </div>
          )}

          {/* Teleprompter Reading Guide (Focus Line) */}
          {mode === 'recording' && settings.showFocusGuide && (
             <div className="absolute top-[30%] left-0 right-0 h-32 bg-gradient-to-b from-transparent via-blue-500/10 to-transparent pointer-events-none z-20 flex items-center">
                <div className="w-full h-px bg-gradient-to-r from-transparent via-blue-500/50 to-transparent shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>
                <div className="absolute left-8 w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.8)]"></div>
                <div className="absolute right-8 w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.8)]"></div>
             </div>
          )}

          {/* Teleprompter Text Container */}
          {mode === 'recording' && (
            <div className="absolute inset-0 z-10 flex flex-col pointer-events-none mask-fade overflow-hidden">
               <div 
                 ref={textContainerRef}
                 className="absolute left-1/2 -translate-x-1/2 px-8 pointer-events-none"
                 style={{
                   width: `${settings.maxWidth}%`,
                   willChange: 'transform' // GPU acceleration
                 }}
               >
                 <p 
                   className="font-black text-white whitespace-pre-wrap tracking-tight"
                   style={{
                     fontSize: `${settings.fontSize}px`,
                     lineHeight: '1.2',
                     textAlign: settings.align,
                     transform: settings.mirror ? 'scaleX(-1)' : 'none',
                     textShadow: '0 8px 30px rgba(0,0,0,0.9), 0 2px 10px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,1)'
                   }}
                 >
                   {content}
                 </p>
               </div>
            </div>
          )}
        </div>
      )}

      {/* Playback Mode */}
      {mode === 'playback' && (
        <div className="flex-1 flex flex-col items-center p-4 sm:p-8 bg-neutral-950 relative overflow-hidden">
          {/* Subtle Background Glows */}
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-[120px] pointer-events-none"></div>
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none"></div>

          <div className="max-w-5xl w-full flex-1 min-h-0 flex flex-col z-10 relative">
            
            <div className="shrink-0 flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-3xl font-black tracking-tight text-white mb-2">Review Recording</h2>
                <p className="text-neutral-400 font-medium">Your video has been processed and is ready for export.</p>
              </div>
              {recordedVideoURL && (
                <div className="hidden sm:flex items-center gap-2 bg-green-500/10 border border-green-500/20 text-green-400 px-4 py-2 rounded-full">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.8)]"></div>
                  <span className="text-xs font-bold tracking-widest uppercase">Ready</span>
                </div>
              )}
            </div>
            
            {recordedVideoURL ? (
              <div className="flex-1 min-h-0 flex flex-col bg-neutral-900/40 backdrop-blur-2xl border border-white/5 p-3 sm:p-5 rounded-[2rem] shadow-2xl">
                <div className="flex-1 min-h-0 w-full bg-black rounded-[1.5rem] overflow-hidden relative group border border-white/5 shadow-inner flex items-center justify-center">
                  <video 
                    src={recordedVideoURL} 
                    controls 
                    className="w-full h-full object-contain"
                  />
                </div>
                
                <div className="shrink-0 mt-5 flex flex-col sm:flex-row items-center justify-between gap-6 px-3 pb-2">
                  <div className="flex items-center gap-3 text-neutral-400 text-sm font-medium">
                    <Video className="w-5 h-5 text-neutral-500" />
                    <span>WebM Format (HD)</span>
                    <span className="w-1.5 h-1.5 bg-neutral-700 rounded-full"></span>
                    <span>Local Processing</span>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                    <button 
                      onClick={reset}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 bg-transparent hover:bg-white/5 text-neutral-400 hover:text-white font-medium py-3 px-6 rounded-xl transition-all"
                    >
                      <RefreshCw className="w-4 h-4" /> Discard & Retake
                    </button>
                    <a 
                      href={recordedVideoURL} 
                      download={`teleprompter-${new Date().toISOString().slice(0,10)}.webm`}
                      className="w-full sm:w-auto flex items-center justify-center gap-2 bg-white hover:bg-neutral-200 text-black font-bold py-3 px-8 rounded-xl transition-all transform active:scale-95 shadow-[0_0_20px_rgba(255,255,255,0.15)]"
                    >
                      <Download className="w-4 h-4" /> Save to Device
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-16 bg-neutral-900/40 backdrop-blur-2xl border border-white/5 rounded-[2rem] text-center shadow-2xl mt-8">
                <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Video className="w-8 h-8 text-neutral-500" />
                </div>
                <h3 className="text-2xl font-bold text-white mb-3">No Video Found</h3>
                <p className="text-neutral-400 mb-10 max-w-md mx-auto leading-relaxed">The recording may have been interrupted or your browser prevented the capture from starting.</p>
                <button 
                  onClick={reset}
                  className="bg-white hover:bg-neutral-200 text-black font-bold py-4 px-10 rounded-full transition-all transform active:scale-95 shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                >
                  Return to Editor
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default App
