/**
 * @name $ilnceCore
 * @author $ilnce
 * @description Made by $ilnce. Red galaxy star field — 20+ effects, full settings panel, HUD with ping/CPU/GPU/time. REQUIRES the $ilnceCore.theme.css to be installed alongside this plugin or it will not work correctly. Keybinds: SHIFT=Hyperdrive  T=Time Warp  G=Reverse Gravity  CTRL+drag=Paint  Right-click=Gravity Gun  Double-click=Black Hole.
 * @version 4.1.0
 * @website https://github.com
 * @source https://github.com
 */

module.exports = class $ilnceCore {

  get defaultSettings() {
    return {
      showHUD:       true,
      centerText:    '$ilnce',
      accentColor:   '#d6001c',
      starColor:     '#ff7590',
      starCount:     160,   
      connectDist:   140,
      fps:           36,
      hudPosition:   'bottom-left',
      timezone:      'local',
      orbitCount:    8,
      shootFreq:     6000,
      cometShower:   false,
      cometCount:    6,
      starTrails:    false,
      parallax:      true,
      hyperdrive:    true,
      pulseWaves:    true,
      aurora:        true,
      pulsarBeam:    true,
      gridWarp:      false,  
      nebulaClouds:  true,
      supernova:     true,
      gravityGun:    true,
      timeWarp:      true,
      reverseGrav:   true,
      starPainting:  true,
      blackHole:     true,
      statusWeather: true,
      messageBurst:  true,
      usernameGlow:  true,
      hudRAM:        true,
      hudUptime:     true,
      hudMoonPhase:  true,
      hudECG:        true,
      autoTune:      true,
      preset1: null, preset2: null, preset3: null,
    };
  }

  constructor() {
    this.canvas        = null;
    this.ctx           = null;
    this.stars         = [];
    this.shooters      = [];
    this.ripples       = [];
    this.pulses        = [];
    this.orbitStars    = [];
    this.nebulaClouds  = [];
    this.blackHoles    = [];
    this.hud           = null;
    this.hudInterval   = null;
    this.hudMinimized  = false;
    this.pulseInterval = null;
    this.novaTimer     = null;
    this.lastCPU       = null;
    this.lastClick     = 0;
    this.lastDblClick  = 0;
    this.startTime     = Date.now();
    this.pingHistory   = new Array(40).fill(0);
    this.pulsarAngle   = 0;
    this.auroraOffset  = 0;
    this.hyperActive   = false;
    this.timeScale     = 1;
    this.reverseGravity= false;
    this.ctrlPainting  = false;
    this.paintCooldown = 0;
    this.rightDrag     = null;
    this.supernovaState= null;
    this.mouse         = { x: -9999, y: -9999 };
    this.raf           = null;
    this.lastFrame     = 0;
    this.actualFPS     = 36;
    this.fpsFrames     = 0;
    this.fpsTimer      = 0;
    this._shootTimer   = null;

    this._onMove       = this._onMouseMove.bind(this);
    this._onResize     = this._onWindowResize.bind(this);
    this._onClick      = this._onMouseClick.bind(this);
    this._onDblClick   = this._onDblClick.bind(this);
    this._onKeyDown    = this._onKeyDown.bind(this);
    this._onKeyUp      = this._onKeyUp.bind(this);
    this._onMouseDown  = this._onMouseDown.bind(this);
    this._onMouseUp    = this._onMouseUp.bind(this);
    this._onCtxMenu    = (e) => { if(this.cfg.gravityGun) e.preventDefault(); };
    this._onVisibility = this._onVisibilityChange.bind(this);
    this._paused       = false;
    this._frameGrid    = null;
    this._avatarCache  = null;
    this._avatarTimer  = 0;
    this._statusCache  = 'online';
    this._statusTimer  = 0;

    this.cfg = Object.assign({}, this.defaultSettings,
      BdApi.Data.load('$ilnceCore', 'settings') || {}
    );
    this.CONNECT_DIST   = this.cfg.connectDist;
    this.CURSOR_DIST    = 200;
    this.REPULSE_DIST   = 38;
    this.REPULSE_FORCE  = 0.08;
    this.CURSOR_FORCE   = 0.010;
    this.CURSOR_RELEASE = 0.88;
    this.SPEED          = 0.28;
    this.FRAME_MS       = 1000 / this.cfg.fps;
    this.CELL_SIZE      = 160;
    this._accentRGB     = [214,0,28];
    this._starRGB       = [255,117,144];
  }
  _save()         { BdApi.Data.save('$ilnceCore','settings',this.cfg); }
  _hexToRgb(h)    { const r=/^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(h);return r?[parseInt(r[1],16),parseInt(r[2],16),parseInt(r[3],16)]:null; }
  _parseColors()  { this._accentRGB=this._hexToRgb(this.cfg.accentColor)||[214,0,28];this._starRGB=this._hexToRgb(this.cfg.starColor)||[255,117,144]; }
  _rgba(rgb,a)    { return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${typeof a==='number'?a.toFixed(2):a})`; }
  _resetShadow()  { this.ctx.shadowBlur=0;this.ctx.shadowColor='transparent';this.ctx.globalAlpha=1;this.ctx.lineWidth=1; }
  _getMoonPhase() {
    const days=((Date.now()-new Date('2000-01-06T18:14:00Z'))/86400000);
    const n=(((days%29.53058867)+29.53058867)%29.53058867)/29.53058867;
    const phases=[
      {name:'New',       e:'🌑',r:[0,.075]},{name:'Wax Cresc', e:'🌒',r:[.075,.25]},
      {name:'1st Qtr',   e:'🌓',r:[.25,.35]},{name:'Wax Gibb', e:'🌔',r:[.35,.50]},
      {name:'Full Moon', e:'🌕',r:[.50,.575]},{name:'Wan Gibb', e:'🌖',r:[.575,.75]},
      {name:'Last Qtr',  e:'🌗',r:[.75,.85]},{name:'Wan Cresc',e:'🌘',r:[.85,1.0]},
    ];
    return phases.find(p=>n>=p.r[0]&&n<p.r[1])||phases[0];
  }
  _getTime() {
    const tzMap={local:undefined,UTC:'UTC',EST:'America/New_York',CST:'America/Chicago',MST:'America/Denver',PST:'America/Los_Angeles',GMT:'Europe/London',CET:'Europe/Paris',JST:'Asia/Tokyo',AEST:'Australia/Sydney'};
    const tz=this.cfg.timezone,opts={hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true};
    if(tz!=='local'&&tzMap[tz])opts.timeZone=tzMap[tz];
    const label=tz==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop().replace('_',' '):tz;
    return{time:new Date().toLocaleTimeString('en-US',opts),label};
  }
  _getPing() {
    const fns=[
      ()=>BdApi.Webpack.getStore?.('RTCConnectionStore')?.getPing?.(),
      ()=>BdApi.Webpack.getStore?.('MediaEngineStore')?.getPing?.(),
      ()=>BdApi.findModuleByProps?.('getAverageHeartbeatLatency')?.getAverageHeartbeatLatency?.(),
      ()=>BdApi.findModuleByProps?.('getPing')?.getPing?.(),
      ()=>BdApi.findModuleByProps?.('getLatency','getStatus')?.getLatency?.(),
      ()=>BdApi.findModuleByProps?.('getSocket')?.getSocket?.()?.heartbeatLatency,
      ()=>BdApi.findModuleByProps?.('heartbeatLatency')?.heartbeatLatency,
    ];
    for(const fn of fns){try{const v=fn();if(typeof v==='number'&&v>0&&v<5000)return Math.round(v);}catch(_){}}
    try{
      let f=null;
      BdApi.Webpack.getModule(m=>{if(f!==null)return false;try{
        if(typeof m?.getAverageHeartbeatLatency==='function'){const v=m.getAverageHeartbeatLatency();if(typeof v==='number'&&v>0&&v<5000){f=v;return true;}}
        if(typeof m?.getLatency==='function'){const v=m.getLatency();if(typeof v==='number'&&v>0&&v<5000){f=v;return true;}}
        if(typeof m?.heartbeatLatency==='number'&&m.heartbeatLatency>0){f=m.heartbeatLatency;return true;}
      }catch(_){}return false;},{first:false,searchExports:true});
      if(f!==null)return Math.round(f);
    }catch(_){}
    return null;
  }
  _getStatus() {
    try{
      const PS=BdApi.Webpack.getStore?.('PresenceStore');
      const US=BdApi.Webpack.getStore?.('UserStore');
      const uid=US?.getCurrentUser?.()?.id;
      if(PS&&uid)return PS.getStatus?.(uid)||'online';
      const m=BdApi.findModuleByProps?.('getStatus','getActivities');
      const u=BdApi.findModuleByProps?.('getCurrentUser')?.getCurrentUser?.();
      if(m&&u)return m.getStatus?.(u.id)||'online';
    }catch(_){}
    return 'online';
  }

  _getAvatarCenterRaw(){
    for(const sel of['[class*="avatarWrapper-"]','[class*="avatar-"]','[class*="panels-"] [class*="avatar"]']){
      const els=document.querySelectorAll(sel);
      for(let i=els.length-1;i>=0;i--){const el=els[i],r=el.getBoundingClientRect();if(r.top>window.innerHeight*0.75&&r.left<300&&r.width>0)return{x:r.left+r.width/2,y:r.top+r.height/2,r:r.width/2};}
    }
    return null;
  }
  _getStatusCached(now){
    if(now-this._statusTimer>3000){
      this._statusTimer=now;
      this._statusCache=this._getStatus();
    }
    return this._statusCache;
  }

  _statusModifiersCached(now){
    if(!this.cfg.statusWeather)return{sm:1,am:1};
    switch(this._getStatusCached(now)){
      case 'idle':      return{sm:0.35,am:0.55};
      case 'dnd':       return{sm:1.6, am:1.0};  
      case 'invisible':
      case 'offline':   return{sm:0.18,am:0.3};
      default:          return{sm:1,   am:1};
    }
  }

  _positionHUD(){
    if(!this.hud)return;
    const p=this.cfg.hudPosition;
    this.hud.style.bottom=p.includes('bottom')?'52px':'auto';
    this.hud.style.top   =p.includes('top')   ?'52px':'auto';
    this.hud.style.left  =p.includes('left')  ?'72px':'auto';
    this.hud.style.right =p.includes('right') ?'16px':'auto';
  }
  getSettingsPanel() {
    const cfg=this.cfg,self=this;
    if(!document.getElementById('ic-style')){
      const s=document.createElement('style');s.id='ic-style';
      s.textContent=`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Rajdhani:wght@400;500;600&display=swap');

        .ic-panel {
          font-family: 'Rajdhani', 'Segoe UI', sans-serif;
          background: linear-gradient(160deg, #08000f 0%, #04000a 100%);
          border: 1px solid rgba(160,0,20,.35);
          border-radius: 14px;
          padding: 0;
          max-width: 480px;
          overflow: hidden;
          box-shadow: 0 24px 80px rgba(0,0,0,.85), 0 0 40px rgba(140,0,18,.12);
        }

        .ic-panel-inner {
          padding: 22px 22px 18px;
        }

        .ic-header {
          background: linear-gradient(135deg, rgba(160,0,20,.22) 0%, rgba(80,0,10,.12) 100%);
          border-bottom: 1px solid rgba(160,0,20,.25);
          padding: 16px 22px 14px;
          margin-bottom: 0;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .ic-header-icon {
          width: 28px; height: 28px;
          background: linear-gradient(135deg, rgba(200,0,25,.7), rgba(140,0,15,.5));
          border: 1px solid rgba(200,0,25,.4);
          border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
          font-size: 13px;
          box-shadow: 0 0 12px rgba(180,0,22,.35);
          flex-shrink: 0;
        }

        .ic-title {
          font-family: 'Orbitron', sans-serif;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: .22em;
          color: rgba(255,255,255,.9);
          text-shadow: 0 0 14px rgba(220,0,30,.6);
          margin: 0;
          line-height: 1;
        }

        .ic-title-sub {
          font-size: 9px;
          letter-spacing: .12em;
          color: rgba(200,80,100,.6);
          margin-top: 3px;
          font-family: 'Rajdhani', sans-serif;
          font-weight: 500;
        }

        .ic-section {
          display: flex;
          align-items: center;
          gap: 8px;
          font-family: 'Orbitron', sans-serif;
          font-size: 8px;
          font-weight: 700;
          letter-spacing: .22em;
          color: rgba(200,0,25,.7);
          text-transform: uppercase;
          margin: 18px 0 10px;
          padding-bottom: 7px;
          border-bottom: 1px solid rgba(160,0,20,.18);
        }

        .ic-section::before {
          content: '';
          display: inline-block;
          width: 3px; height: 10px;
          background: linear-gradient(180deg, rgba(220,0,28,1), rgba(140,0,15,.4));
          border-radius: 2px;
          flex-shrink: 0;
          box-shadow: 0 0 6px rgba(200,0,25,.6);
        }

        .ic-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;
          gap: 14px;
          padding: 7px 10px;
          border-radius: 8px;
          background: rgba(255,255,255,.018);
          border: 1px solid rgba(255,255,255,.04);
          transition: background .15s, border-color .15s;
        }

        .ic-row:hover {
          background: rgba(180,0,22,.07);
          border-color: rgba(180,0,22,.15);
        }

        .ic-label {
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          font-weight: 600;
          letter-spacing: .04em;
          color: rgba(240,210,220,.88);
          flex: 1;
          line-height: 1.2;
        }

        .ic-sub {
          font-family: 'Rajdhani', sans-serif;
          font-size: 10px;
          font-weight: 400;
          color: rgba(180,120,140,.5);
          margin-top: 1px;
          letter-spacing: .02em;
          line-height: 1.2;
        }

        .ic-hint {
          font-family: 'Rajdhani', sans-serif;
          font-size: 10px;
          color: rgba(160,100,120,.38);
          margin-top: 2px;
          letter-spacing: .02em;
          padding: 0 10px 4px;
        }

        .ic-toggle {
          position: relative;
          width: 40px; height: 22px;
          cursor: pointer;
          flex-shrink: 0;
        }

        .ic-toggle input { display: none; }

        .ic-track {
          position: absolute; inset: 0;
          background: rgba(40,0,8,.9);
          border: 1px solid rgba(120,0,15,.5);
          border-radius: 11px;
          transition: background .2s, border-color .2s, box-shadow .2s;
        }

        .ic-toggle input:checked ~ .ic-track {
          background: linear-gradient(135deg, rgba(190,0,25,.7), rgba(150,0,18,.6));
          border-color: rgba(220,0,28,.6);
          box-shadow: 0 0 10px rgba(200,0,25,.35), inset 0 1px 0 rgba(255,100,120,.15);
        }

        .ic-thumb {
          position: absolute;
          top: 3px; left: 3px;
          width: 16px; height: 16px;
          background: rgba(180,100,120,.7);
          border-radius: 50%;
          transition: transform .22s cubic-bezier(.4,0,.2,1), background .2s;
          pointer-events: none;
          box-shadow: 0 1px 4px rgba(0,0,0,.5);
        }

        .ic-toggle input:checked ~ .ic-track .ic-thumb {
          transform: translateX(18px);
          background: rgba(255,190,200,1);
          box-shadow: 0 0 8px rgba(255,120,140,.6), 0 1px 4px rgba(0,0,0,.4);
        }

        .ic-input {
          background: rgba(8,0,14,.95);
          border: 1px solid rgba(140,0,18,.4);
          border-radius: 7px;
          color: rgba(255,210,220,.9);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          font-weight: 500;
          padding: 6px 10px;
          width: 130px;
          outline: none;
          letter-spacing: .04em;
          transition: border-color .2s, box-shadow .2s;
          box-shadow: inset 0 1px 0 rgba(0,0,0,.3);
        }

        .ic-input:focus {
          border-color: rgba(210,0,26,.6);
          box-shadow: 0 0 0 2px rgba(180,0,22,.15), inset 0 1px 0 rgba(0,0,0,.3);
        }

        .ic-color-wrap {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .ic-colorpick {
          width: 34px; height: 30px;
          border: 1px solid rgba(160,0,20,.45);
          border-radius: 7px;
          cursor: pointer;
          padding: 0;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0,0,0,.4);
          flex-shrink: 0;
        }

        .ic-hexinput {
          width: 90px !important;
          font-family: 'Orbitron', monospace !important;
          font-size: 10px !important;
          letter-spacing: .08em !important;
        }

        .ic-slider-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .ic-slider {
          -webkit-appearance: none;
          width: 130px; height: 3px;
          background: linear-gradient(90deg, rgba(200,0,25,.5), rgba(80,0,10,.6));
          border-radius: 2px;
          outline: none;
          border: none;
        }

        .ic-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 16px; height: 16px;
          border-radius: 50%;
          background: linear-gradient(135deg, rgba(255,120,140,1), rgba(210,0,28,.9));
          box-shadow: 0 0 8px rgba(210,0,28,.6), 0 2px 4px rgba(0,0,0,.5);
          cursor: pointer;
          border: 1px solid rgba(255,150,170,.3);
          transition: box-shadow .15s;
        }

        .ic-slider::-webkit-slider-thumb:hover {
          box-shadow: 0 0 14px rgba(220,0,30,.8), 0 2px 6px rgba(0,0,0,.5);
        }

        .ic-val {
          font-family: 'Orbitron', monospace;
          font-size: 10px;
          font-weight: 600;
          color: rgba(220,0,28,.9);
          min-width: 32px;
          text-align: right;
          text-shadow: 0 0 6px rgba(200,0,25,.5);
        }

        .ic-select {
          background: rgba(8,0,14,.95);
          border: 1px solid rgba(140,0,18,.4);
          border-radius: 7px;
          color: rgba(240,210,220,.9);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          font-weight: 500;
          padding: 6px 10px;
          outline: none;
          cursor: pointer;
          transition: border-color .2s;
        }

        .ic-select:focus {
          border-color: rgba(210,0,26,.6);
        }

        .ic-btn {
          background: linear-gradient(135deg, rgba(160,0,20,.5), rgba(100,0,12,.4));
          border: 1px solid rgba(180,0,22,.35);
          border-radius: 7px;
          color: rgba(255,160,180,.75);
          font-family: 'Orbitron', sans-serif;
          font-size: 9px;
          font-weight: 600;
          letter-spacing: .1em;
          padding: 6px 13px;
          cursor: pointer;
          transition: all .18s;
          margin: 2px;
          box-shadow: 0 2px 8px rgba(0,0,0,.3);
        }

        .ic-btn:hover {
          background: linear-gradient(135deg, rgba(210,0,28,.65), rgba(160,0,20,.55));
          border-color: rgba(220,0,28,.55);
          color: rgba(255,200,210,1);
          box-shadow: 0 0 14px rgba(190,0,24,.4), 0 2px 8px rgba(0,0,0,.4);
          transform: translateY(-1px);
        }

        .ic-btn:active { transform: translateY(0); }

        .ic-btn-sm {
          font-size: 8px;
          padding: 4px 9px;
          letter-spacing: .08em;
        }

        .ic-btn-danger {
          border-color: rgba(100,0,10,.4);
          color: rgba(200,80,100,.6);
        }

        .ic-hr {
          border: none;
          border-top: 1px solid rgba(160,0,20,.14);
          margin: 14px 0;
        }

        .ic-preset-row {
          display: flex;
          gap: 6px;
          margin-bottom: 8px;
          align-items: center;
          padding: 6px 10px;
          background: rgba(255,255,255,.016);
          border-radius: 8px;
          border: 1px solid rgba(255,255,255,.04);
        }

        .ic-preset-label {
          font-size: 10px;
          font-family: 'Orbitron', sans-serif;
          font-weight: 600;
          color: rgba(200,140,155,.65);
          min-width: 54px;
          letter-spacing: .08em;
        }

        .ic-textarea {
          width: 100%;
          height: 54px;
          background: rgba(5,0,10,.9);
          color: rgba(200,160,175,.8);
          border: 1px solid rgba(140,0,18,.35);
          border-radius: 7px;
          font-size: 9px;
          padding: 6px 8px;
          resize: none;
          font-family: 'Courier New', monospace;
          letter-spacing: .03em;
          box-sizing: border-box;
          outline: none;
          transition: border-color .2s;
        }

        .ic-textarea:focus {
          border-color: rgba(200,0,25,.5);
        }

        .ic-badge {
          display: inline-block;
          font-family: 'Orbitron', sans-serif;
          font-size: 7px;
          font-weight: 700;
          letter-spacing: .1em;
          color: rgba(180,0,22,.8);
          background: rgba(180,0,22,.12);
          border: 1px solid rgba(180,0,22,.25);
          border-radius: 4px;
          padding: 1px 5px;
          margin-left: 4px;
          vertical-align: middle;
        }
      `;document.head.appendChild(s);
    }

    const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e;};
    const lc=(l,s)=>{const d=el('div');d.appendChild(el('div','ic-label',l));if(s)d.appendChild(el('div','ic-sub',s));return d;};
    const row=(...c)=>{const r=el('div','ic-row');c.forEach(x=>r.appendChild(x));return r;};
    const sec=t=>{const d=el('div','ic-section');d.appendChild(document.createTextNode(t));return d;};
    const hr=()=>el('hr','ic-hr');
    const badge=t=>{const b=el('span','ic-badge',t);return b;};

    const mkToggle=(label,sub,key)=>{
      const lbl=document.createElement('label');lbl.className='ic-toggle';
      const inp=document.createElement('input');inp.type='checkbox';inp.checked=cfg[key];
      const trk=el('div','ic-track');trk.appendChild(el('div','ic-thumb'));
      lbl.appendChild(inp);lbl.appendChild(trk);
      inp.addEventListener('change',e=>{cfg[key]=e.target.checked;self._save();self._applySettings();});
      return row(lc(label,sub),lbl);
    };
    const mkColor=(label,sub,key)=>{
      const ci=document.createElement('input');ci.type='color';ci.className='ic-colorpick';ci.value=cfg[key];
      const hi=document.createElement('input');hi.type='text';hi.className='ic-input rgp-hexinput';hi.value=cfg[key];hi.maxLength=7;hi.placeholder='#ff0000';
      ci.addEventListener('input',e=>{cfg[key]=e.target.value;hi.value=e.target.value;self._save();self._applySettings();});
      hi.addEventListener('change',e=>{const v=e.target.value.trim();if(/^#[0-9a-fA-F]{6}$/.test(v)){cfg[key]=v;ci.value=v;self._save();self._applySettings();}});
      const w=el('div','ic-color-wrap');w.appendChild(ci);w.appendChild(hi);
      return row(lc(label,sub),w);
    };
    const mkText=(label,sub,key,ph)=>{
      const inp=document.createElement('input');inp.type='text';inp.className='ic-input';inp.value=cfg[key];inp.placeholder=ph;inp.maxLength=20;
      inp.addEventListener('change',e=>{cfg[key]=e.target.value||ph;self._save();self._applySettings();});
      return row(lc(label,sub),inp);
    };
    const mkSlider=(label,sub,key,min,max,step,fmt)=>{
      const sld=document.createElement('input');sld.type='range';sld.className='ic-slider';sld.min=min;sld.max=max;sld.step=step;sld.value=cfg[key];
      const ve=el('span','ic-val',fmt?fmt(cfg[key]):String(cfg[key]));
      sld.addEventListener('input',e=>{const v=parseFloat(e.target.value);cfg[key]=v;ve.textContent=fmt?fmt(v):v;self._save();self._applySettings();});
      const rt=el('div','ic-slider-wrap');rt.appendChild(sld);rt.appendChild(ve);
      return row(lc(label,sub),rt);
    };
    const mkSelect=(label,sub,key,opts)=>{
      const sel=el('select','ic-select');
      opts.forEach(o=>{const op=document.createElement('option');op.value=o.v;op.textContent=o.l;if(cfg[key]===o.v)op.selected=true;sel.appendChild(op);});
      sel.addEventListener('change',e=>{cfg[key]=e.target.value;self._save();self._applySettings();});
      return row(lc(label,sub),sel);
    };

    const panel=el('div','ic-panel');

    const header=el('div','ic-header');
    const icon=el('div','ic-header-icon','✦');
    const titleWrap=el('div');
    const title=el('div','ic-title','$ILNCE CORE');
    const titleSub=el('div','ic-title-sub','BETTERDISCORD — v4.1');
    titleWrap.appendChild(title);titleWrap.appendChild(titleSub);
    header.appendChild(icon);header.appendChild(titleWrap);
    panel.appendChild(header);

    const inner=el('div','ic-panel-inner');

    inner.appendChild(sec('Background Text'));
    inner.appendChild(mkText('Center Name','Text in the galaxy core','centerText','$ilnce'));

    inner.appendChild(sec('Colors'));
    inner.appendChild(mkColor('Accent Color','Lines, glow, HUD, orbits, effects','accentColor'));
    inner.appendChild(mkColor('Star Color','Particle + orbit + comet color','starColor'));

    inner.appendChild(sec('Particles'));
    inner.appendChild(mkSlider('Star Count',       'More = more GPU',          'starCount',  40,300,10));
    inner.appendChild(mkSlider('Connection Range', 'Star line distance',       'connectDist',60,260,10));
    inner.appendChild(mkSlider('FPS Cap',          'Lower = less CPU/GPU',     'fps',        18, 60, 6));
    inner.appendChild(mkSlider('Orbit Stars',      'Around your avatar',       'orbitCount',  0, 16, 1));
    inner.appendChild(mkSlider('Shoot Freq',       'Seconds between comets',   'shootFreq',2000,20000,1000,v=>`${(v/1000).toFixed(0)}s`));
    inner.appendChild(mkToggle('Star Trails',      'Stars leave fading paths', 'starTrails'));
    inner.appendChild(mkToggle('Parallax Depth',   '3D depth effect with mouse','parallax'));
    const cometRow=mkToggle('Comet Shower','Fire multiple comets at once','cometShower');
    inner.appendChild(cometRow);
    inner.appendChild(mkSlider('Shower Count',     'Comets per shower burst',  'cometCount', 2, 20, 1));

    inner.appendChild(sec('Visual Effects'));
    inner.appendChild(mkToggle('Aurora Borealis',  'Color waves at top of screen',  'aurora'));
    inner.appendChild(mkToggle('Pulsar Beam',      'Rotating light sweep from center','pulsarBeam'));
    inner.appendChild(mkToggle('Grid Warp',        'Spacetime grid bends to cursor (CPU heavy — RTX+ recommended)','gridWarp'));
    inner.appendChild(mkToggle('Nebula Clouds',    'Drifting color fog blobs',       'nebulaClouds'));
    inner.appendChild(mkToggle('Pulse Waves',      'Rings expand from screen center','pulseWaves'));
    inner.appendChild(mkToggle('Supernova',        'Hourly random star explosion',   'supernova'));

    inner.appendChild(sec('Interactions — Keyboard & Mouse'));
    const hrow=mkToggle('Hyperdrive','SHIFT — blast stars from cursor','hyperdrive');
    hrow.appendChild(el('div','ic-hint','  ↳ Hold SHIFT anywhere'));
    inner.appendChild(hrow);
    const twrow=mkToggle('Time Warp','T — slow everything to 10% speed','timeWarp');
    twrow.appendChild(el('div','ic-hint','  ↳ Hold T to slow time'));
    inner.appendChild(twrow);
    const rgrow=mkToggle('Reverse Gravity','G — flip gravity upward','reverseGrav');
    rgrow.appendChild(el('div','ic-hint','  ↳ Hold G to invert gravity'));
    inner.appendChild(rgrow);
    const sprow=mkToggle('Star Painting','CTRL + mouse — paint stars','starPainting');
    sprow.appendChild(el('div','ic-hint','  ↳ Hold CTRL and move mouse'));
    inner.appendChild(sprow);
    const ggrow=mkToggle('Gravity Gun','Right click drag — pull stars','gravityGun');
    ggrow.appendChild(el('div','ic-hint','  ↳ Hold right click and drag'));
    inner.appendChild(ggrow);
    const bhrow=mkToggle('Black Hole','Double click — gravity well + explosion','blackHole');
    bhrow.appendChild(el('div','ic-hint','  ↳ Double click anywhere'));
    inner.appendChild(bhrow);

    inner.appendChild(sec('Discord Integration'));
    inner.appendChild(mkToggle('Status Weather',  'Stars react to your status (online/idle/dnd)','statusWeather'));
    inner.appendChild(mkToggle('Message Burst',   'Stars shoot from input when you send a msg', 'messageBurst'));
    inner.appendChild(mkToggle('Username Glow',   'Your name glows in chat in accent color',    'usernameGlow'));

    inner.appendChild(hr());
    inner.appendChild(sec('System HUD'));
    inner.appendChild(mkToggle('Show HUD',         'Ping / CPU / GPU / Time overlay', 'showHUD'));
    inner.appendChild(mkSelect('HUD Position',     'Where the HUD appears',           'hudPosition',[
      {v:'bottom-left',l:'Bottom Left'},{v:'bottom-right',l:'Bottom Right'},
      {v:'top-left',l:'Top Left'},{v:'top-right',l:'Top Right'},
    ]));
    inner.appendChild(mkSelect('Timezone',         'Clock timezone',                  'timezone',[
      {v:'local',l:'Local (Auto)'},{v:'UTC',l:'UTC'},{v:'EST',l:'EST — New York'},
      {v:'CST',l:'CST — Chicago'},{v:'MST',l:'MST — Denver'},{v:'PST',l:'PST — LA'},
      {v:'GMT',l:'GMT — London'},{v:'CET',l:'CET — Paris'},{v:'JST',l:'JST — Tokyo'},{v:'AEST',l:'AEST — Sydney'},
    ]));
    inner.appendChild(mkToggle('RAM Usage',        'Show memory in HUD',    'hudRAM'));
    inner.appendChild(mkToggle('Uptime',           'Show session uptime',   'hudUptime'));
    inner.appendChild(mkToggle('Moon Phase',       'Show current moon phase','hudMoonPhase'));
    inner.appendChild(mkToggle('ECG Ping Graph',   'Scrolling ping chart',  'hudECG'));
    inner.appendChild(mkToggle('Auto Tune',        'Auto adjust star count for FPS','autoTune'));

    inner.appendChild(hr());
    inner.appendChild(sec('Color Presets'));
    [1,2,3].forEach(n=>{
      const key=`preset${n}`;
      const pr=el('div','ic-preset-row');
      const lbl=el('div','ic-preset-label',`Slot ${n}: ${cfg[key]?'●':'○'}`);
      const sb=el('button','ic-btn rgp-btn-sm','SAVE');
      const lb=el('button','ic-btn rgp-btn-sm','LOAD');
      const clr=el('button','ic-btn rgp-btn-sm','✕');
      sb.addEventListener('click',()=>{
        cfg[key]={accentColor:cfg.accentColor,starColor:cfg.starColor,starCount:cfg.starCount,connectDist:cfg.connectDist,fps:cfg.fps};
        self._save();lbl.textContent=`Slot ${n}: ●`;
      });
      lb.addEventListener('click',()=>{if(!cfg[key])return;Object.assign(cfg,cfg[key]);self._save();self._applySettings();panel.replaceWith(self.getSettingsPanel());});
      clr.addEventListener('click',()=>{cfg[key]=null;self._save();lbl.textContent=`Slot ${n}: ○`;});
      pr.appendChild(lbl);pr.appendChild(sb);pr.appendChild(lb);pr.appendChild(clr);
      inner.appendChild(pr);
    });

    inner.appendChild(sec('Import / Export'));
    const exportKeys=['accentColor','starColor','starCount','connectDist','fps','orbitCount','shootFreq','starTrails','parallax','aurora','pulsarBeam','gridWarp','nebulaClouds','pulseWaves','supernova','hyperdrive','statusWeather','messageBurst','usernameGlow','hudPosition','timezone','hudRAM','hudUptime','hudMoonPhase','hudECG'];
    const exportData=Object.fromEntries(exportKeys.map(k=>[k,cfg[k]]));
    const ta=el('textarea','ic-textarea');ta.value=JSON.stringify(exportData,null,0);
    const importBtn=el('button','ic-btn','↓ IMPORT');
    importBtn.style.marginTop='6px';
    importBtn.addEventListener('click',()=>{
      try{const d=JSON.parse(ta.value);Object.assign(cfg,d);self._save();self._applySettings();BdApi.showToast?.('Settings imported!',{type:'success'});}
      catch(e){BdApi.showToast?.('Invalid config JSON',{type:'error'});}
    });
    inner.appendChild(ta);inner.appendChild(importBtn);

    inner.appendChild(hr());
    const btnRow=el('div');btnRow.style.display='flex';btnRow.style.gap='8px';
    const novaBtn=el('button','ic-btn','💥 TRIGGER SUPERNOVA');
    novaBtn.addEventListener('click',()=>self._triggerSupernova());
    const showerBtn=el('button','ic-btn','☄ COMET SHOWER');
    showerBtn.addEventListener('click',()=>self._launchCometShower());
    btnRow.appendChild(novaBtn);btnRow.appendChild(showerBtn);
    inner.appendChild(btnRow);

    const resetBtn=el('button','ic-btn','↺ RESET DEFAULTS');
    resetBtn.style.marginTop='6px';
    resetBtn.addEventListener('click',()=>{Object.assign(self.cfg,self.defaultSettings);self._save();self._applySettings();panel.replaceWith(self.getSettingsPanel());});
    inner.appendChild(resetBtn);
    panel.appendChild(inner);
    return panel;
  }
  _applySettings() {
    this._parseColors();
    this.CONNECT_DIST=this.cfg.connectDist;
    this.FRAME_MS=1000/this.cfg.fps;
    if(this.stars.filter(s=>!s.burst).length!==this.cfg.starCount)this._spawnStars();
    if(this.orbitStars.length!==Math.max(0,Math.round(this.cfg.orbitCount)))this._initOrbitStars();
    clearTimeout(this._shootTimer);this._scheduleShooter();
    clearInterval(this.pulseInterval);if(this.cfg.pulseWaves)this._startPulse();
    clearTimeout(this.novaTimer);if(this.cfg.supernova)this._scheduleSupernova();
    if(this.hud){
      const[r,g,b]=this._accentRGB;
      this.hud.style.display=this.cfg.showHUD?'block':'none';
      this.hud.style.color=`rgba(${r},${g},${b},0.82)`;
      this.hud.style.textShadow=`0 0 8px rgba(${r},${g},${b},0.7)`;
      this.hud.style.border=`1px solid rgba(${r},${g},${b},0.3)`;
      this._positionHUD();
    }
    this._updateCenterText();
    this._updateThemeColors();
    this._updateUsernameGlow();
  }

  _updateCenterText(){
    let el=document.getElementById('ic-name-override');
    if(!el){el=document.createElement('style');el.id='ic-name-override';document.head.appendChild(el);}
    const[r,g,b]=this._accentRGB,txt=this.cfg.centerText.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    el.textContent=`#app-mount::after{content:'${txt}' !important;color:rgba(${r},${g},${b},0.66) !important;text-shadow:0 0 20px rgba(${r},${g},${b},.82),0 0 50px rgba(${r},${g},${b},.5) !important;}`;
  }

  _updateThemeColors(){
    let el=document.getElementById('ic-color-override');
    if(!el){el=document.createElement('style');el.id='ic-color-override';document.head.appendChild(el);}
    const[r,g,b]=this._accentRGB,r2=Math.min(255,r+40),g2=Math.min(255,g+24),b2=Math.min(255,b+50);
    el.textContent=`:root{--red:rgb(${r},${g},${b}) !important;--crimson:rgb(${Math.min(255,r+20)},${g},${b}) !important;--rose:rgb(${r2},${g2},${b2}) !important;--soft:rgb(${Math.min(255,r+60)},${Math.min(255,g+50)},${Math.min(255,b+90)}) !important;}
    [class*="pill-"] span{background:linear-gradient(180deg,rgb(${r2},${g2},${b2}),rgb(${r},${g},${b})) !important;box-shadow:0 0 20px rgba(${r},${g},${b},.55) !important;}`;
  }

  _updateUsernameGlow(){
    let el=document.getElementById('ic-username-glow');
    if(!el){el=document.createElement('style');el.id='ic-username-glow';document.head.appendChild(el);}
    if(!this.cfg.usernameGlow){el.textContent='';return;}
    try{
      const u=BdApi.findModuleByProps?.('getCurrentUser')?.getCurrentUser?.();
      if(!u?.username){el.textContent='';return;}
      const[r,g,b]=this._accentRGB,name=u.username.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      el.textContent=`[class*="username-"][data-author-id],span[class*="username-"]{transition:color .2s;}
      [data-text="${name}"],[class*="username-"] [aria-label*="${name}"]{color:rgba(${r},${g},${b},1) !important;text-shadow:0 0 8px rgba(${r},${g},${b},.75) !important;}`;
    }catch(_){el.textContent='';}
  }
  _getAvatarCenterCached(now){
    if(now-this._avatarTimer>2000){
      this._avatarTimer=now;
      this._avatarCache=this._getAvatarCenterRaw();
    }
    return this._avatarCache;
  }
  _getAvatarCenterRaw(){
    if(!this.hud)return;
    const p=this.cfg.hudPosition;
    this.hud.style.bottom=p.includes('bottom')?'52px':'auto';
    this.hud.style.top   =p.includes('top')   ?'52px':'auto';
    this.hud.style.left  =p.includes('left')  ?'72px':'auto';
    this.hud.style.right =p.includes('right') ?'16px':'auto';
  }
  start(){
    this._parseColors();
    this._buildCanvas();
    this._buildHUD();
    this._spawnStars();
    this._initOrbitStars();
    this._initNebulaClouds();
    this._scheduleShooter();
    this._startStats();
    if(this.cfg.pulseWaves)this._startPulse();
    if(this.cfg.supernova)this._scheduleSupernova();
    this._updateCenterText();
    this._updateThemeColors();
    this._updateUsernameGlow();
    this._hookMessageSend();
    this._loop(performance.now());
    window.addEventListener('mousemove',this._onMove,  {passive:true});
    window.addEventListener('resize',  this._onResize,{passive:true});
    window.addEventListener('click',   this._onClick, {passive:true});
    window.addEventListener('dblclick',this._onDblClick);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup',   this._onKeyUp);
    window.addEventListener('mousedown',this._onMouseDown);
    window.addEventListener('mouseup',  this._onMouseUp);
    window.addEventListener('contextmenu',this._onCtxMenu,false);
    document.addEventListener('visibilitychange',this._onVisibility);
  }

  stop(){
    cancelAnimationFrame(this.raf);
    clearTimeout(this._shootTimer);
    clearTimeout(this.novaTimer);
    clearInterval(this.hudInterval);
    clearInterval(this.pulseInterval);
    this._unhookMessageSend();
    window.removeEventListener('mousemove',this._onMove);
    window.removeEventListener('resize',  this._onResize);
    window.removeEventListener('click',   this._onClick);
    window.removeEventListener('dblclick',this._onDblClick);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup',   this._onKeyUp);
    window.removeEventListener('mousedown',this._onMouseDown);
    window.removeEventListener('mouseup',  this._onMouseUp);
    window.removeEventListener('contextmenu',this._onCtxMenu,false);
    document.removeEventListener('visibilitychange',this._onVisibility);
    if(this.canvas?.parentNode)this.canvas.parentNode.removeChild(this.canvas);
    if(this.hud?.parentNode)   this.hud.parentNode.removeChild(this.hud);
    ['ic-style','ic-name-override','ic-color-override','ic-username-glow'].forEach(id=>{const e=document.getElementById(id);if(e)e.parentNode.removeChild(e);});
    this.canvas=null;this.ctx=null;this.hud=null;
    this.stars=[];this.shooters=[];this.ripples=[];this.pulses=[];this.orbitStars=[];this.nebulaClouds=[];this.blackHoles=[];
  }
  _buildCanvas(){
    this.canvas=document.createElement('canvas');
    Object.assign(this.canvas.style,{position:'fixed',top:'0',left:'0',width:'100vw',height:'100vh',pointerEvents:'none',zIndex:'1'});
    this.canvas.width=window.innerWidth;this.canvas.height=window.innerHeight;
    this.ctx=this.canvas.getContext('2d',{alpha:true,desynchronized:true,willReadFrequently:false});
    document.body.appendChild(this.canvas);
  }

  _buildHUD(){
    this.hud=document.createElement('div');
    const[r,g,b]=this._accentRGB;
    Object.assign(this.hud.style,{
      position:'fixed',zIndex:'9999',
      pointerEvents:'auto',
      fontFamily:'"Orbitron","Courier New",monospace',
      fontSize:'10px',letterSpacing:'0.1em',lineHeight:'1.75',
      color:`rgba(${r},${g},${b},0.82)`,
      textShadow:`0 0 8px rgba(${r},${g},${b},0.7)`,
      background:'rgba(2,0,5,0.82)',
      border:`1px solid rgba(${r},${g},${b},0.3)`,
      borderRadius:'6px',
      backdropFilter:'blur(4px)',
      userSelect:'none',
      cursor:'pointer',
      transition:'all .2s ease',
      display:this.cfg.showHUD?'block':'none',
    });
    this._positionHUD();
    this._renderHUD('---','---','---');
    // click anywhere on HUD to toggle minimize
    this.hud.addEventListener('click',()=>{
      this.hudMinimized=!this.hudMinimized;
      this._renderHUD(this._lastPing||'---',this._lastCpu||'---',this._lastGpu||'---');
    });
    document.body.appendChild(this.hud);
  }

  /* renders either the mini pill or the full HUD depending on state */
  _renderHUD(ping,cpu,gpu){
    this._lastPing=ping; this._lastCpu=cpu; this._lastGpu=gpu;
    if(this.hudMinimized){
      this.hud.innerHTML=this._hudMini(ping,cpu,gpu);
      this.hud.style.padding='5px 10px';
      this.hud.style.minWidth='0';
    } else {
      this.hud.innerHTML=this._hudHTML(ping,cpu,gpu);
      this.hud.style.padding='7px 11px';
      this.hud.style.minWidth='124px';
    }
  }

  /* compact single-line pill */
  _hudMini(ping,cpu,gpu){
    const[r,g,b]=this._accentRGB;
    const pn=parseFloat(ping)||0;
    const pc=pn<80?'rgba(0,210,90,.9)':pn<150?'rgba(255,185,0,.9)':'rgba(255,55,70,.9)';
    const ac=`rgba(${r},${g},${b},.85)`;
    const pingTxt=ping==='---'?'<span style="opacity:.4">---</span>':
      `<span style="color:${pc};text-shadow:0 0 6px ${pc};">${ping}</span>`;
    const {time}=this._getTime();
    return `<div style="display:flex;align-items:center;gap:10px;white-space:nowrap;font-size:9px;letter-spacing:.1em;">
      <span style="opacity:.4;font-size:8px;">◈</span>
      <span style="opacity:.4">PING</span>${pingTxt}<span style="opacity:.25;font-size:8px">ms</span>
      <span style="opacity:.18">|</span>
      <span style="opacity:.4">CPU</span><span style="color:${ac}">${cpu}<span style="opacity:.4;font-size:8px">%</span></span>
      <span style="opacity:.18">|</span>
      <span style="opacity:.4">GPU</span><span style="color:${ac}">${gpu}<span style="opacity:.4;font-size:8px">%</span></span>
      <span style="opacity:.18">|</span>
      <span style="color:${ac};opacity:.7;">${time}</span>
      <span style="opacity:.22;font-size:8px;margin-left:2px">▲</span>
    </div>`;
  }

  _hudHTML(ping,cpu,gpu){
    const[r,g,b]=this._accentRGB;
    const bar=(val,col)=>{const p=Math.min(100,Math.max(0,parseFloat(val)||0));return `<div style="width:100%;height:3px;background:rgba(${r},${g},${b},.07);border-radius:2px;margin:1px 0 4px;overflow:hidden;"><div style="width:${p}%;height:100%;background:${col};border-radius:2px;box-shadow:0 0 4px ${col};transition:width .5s;"></div></div>`;};
    const pn=parseFloat(ping)||0,pc=pn<80?'rgba(0,210,90,.9)':pn<150?'rgba(255,185,0,.9)':'rgba(255,55,70,.9)';
    const ac=`rgba(${r},${g},${b},.85)`,ac2=`rgba(${Math.max(0,r-30)},${g},${b},.75)`;
    const{time,label}=this._getTime();
    const moon=this.cfg.hudMoonPhase?this._getMoonPhase():null;
    let ecg='';
    if(this.cfg.hudECG&&this.pingHistory.length>1){
      const vals=this.pingHistory;
      const max=Math.max(...vals,80);
      const pts=vals.map((v,i)=>{const x=(i/(vals.length-1))*98;const y=20-(v/max)*18;return `${x.toFixed(1)},${y.toFixed(1)}`;}).join(' ');
      ecg=`<svg width="100%" height="22" style="margin:2px 0 4px;display:block;overflow:visible;"><polyline points="${pts}" fill="none" stroke="rgba(${r},${g},${b},.6)" stroke-width="1.2" stroke-linejoin="round"/><line x1="0" y1="20" x2="100%" y2="20" stroke="rgba(${r},${g},${b},.08)" stroke-width="0.5"/></svg>`;
    }
    let uptime='';
    if(this.cfg.hudUptime){
      const s=Math.floor((Date.now()-this.startTime)/1000);
      const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),ss=s%60;
      uptime=`<div style="display:flex;justify-content:space-between;font-size:9px;margin-top:2px;"><span style="color:rgba(180,180,200,.45)">UP</span><span style="color:rgba(${r},${g},${b},.6)">${h?h+'h ':''}&nbsp;${m}m ${ss}s</span></div>`;
    }
    let ram='';
    if(this.cfg.hudRAM){
      try{const m=performance?.memory;if(m){const used=Math.round(m.usedJSHeapSize/1048576),total=Math.round(m.jsHeapSizeLimit/1048576);const pct=Math.round((used/total)*100);ram=`<div style="display:flex;justify-content:space-between;gap:8px;font-size:10px;"><span style="color:rgba(180,180,200,.5)">RAM</span><span style="color:${ac}">${used}<span style="opacity:.4;font-size:8px">MB</span></span></div>${bar(pct,ac)}`;}}catch(_){}
    }
    const status=this._getStatus?.();
    const statusDot=status?`<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:${status==='online'?'rgba(0,200,80,.9)':status==='idle'?'rgba(255,180,0,.9)':status==='dnd'?'rgba(255,50,70,.9)':'rgba(100,100,120,.5)'};margin-left:4px;vertical-align:middle;"></span>`:'';
    const hyper=this.hyperActive?`<div style="font-size:8px;letter-spacing:.12em;color:rgba(${r},${g},${b},.9);margin-top:3px;">⚡ HYPERDRIVE</div>`:'';
    const slowmo=this.timeScale<1?`<div style="font-size:8px;letter-spacing:.12em;color:rgba(${r},${g},${b},.7);margin-top:1px;">⏱ TIME WARP</div>`:'';

    return `
      <div style="opacity:.5;font-size:9px;letter-spacing:.15em;margin-bottom:4px;color:rgba(${r},${g},${b},.55);display:flex;justify-content:space-between;align-items:center;">
        <span>◈ SYSTEM${statusDot}</span>
        <span style="opacity:.3;font-size:8px;letter-spacing:.05em;">▼ click</span>
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;font-size:10px;"><span style="color:rgba(180,180,200,.5)">PING</span><span style="color:${pc};text-shadow:0 0 6px ${pc};">${ping}<span style="opacity:.4;font-size:8px">ms</span></span></div>${bar(ping,pc)}${ecg}
      <div style="display:flex;justify-content:space-between;gap:8px;font-size:10px;"><span style="color:rgba(180,180,200,.5)">CPU</span><span style="color:${ac}">${cpu}<span style="opacity:.4;font-size:8px">%</span></span></div>${bar(cpu,ac)}
      <div style="display:flex;justify-content:space-between;gap:8px;font-size:10px;"><span style="color:rgba(180,180,200,.5)">GPU</span><span style="color:${ac2}">${gpu}<span style="opacity:.4;font-size:8px">%</span></span></div>${bar(gpu,ac2)}${ram}
      <div style="border-top:1px solid rgba(${r},${g},${b},.1);margin-top:4px;padding-top:4px;">
        <div style="font-size:11px;letter-spacing:.06em;color:rgba(${r},${g},${b},.85);text-shadow:0 0 6px rgba(${r},${g},${b},.5);">${time}</div>
        <div style="font-size:8px;letter-spacing:.14em;opacity:.42;margin-top:-1px;">${label}${moon?'  '+moon.e+' '+moon.name:''}</div>
      </div>${uptime}${hyper}${slowmo}`;
  }
  _startStats(){try{this.lastCPU=process.getCPUUsage();}catch(_){}this.hudInterval=setInterval(()=>this._pollStats(),1000);}
  _pollStats(){
    let ping='---',cpu='---',gpu='---';
    const p=this._getPing();if(p!==null){ping=p;this.pingHistory.push(p);if(this.pingHistory.length>40)this.pingHistory.shift();}else{this.pingHistory.push(0);if(this.pingHistory.length>40)this.pingHistory.shift();}
    try{const u=process.getCPUUsage();if(this.lastCPU)cpu=Math.min(99,Math.round(u.percentCPUUsage)).toString();this.lastCPU=u;}catch(_){}
    try{const m=performance?.memory;if(m)gpu=Math.min(99,Math.round((m.usedJSHeapSize/m.jsHeapSizeLimit)*100)).toString();}catch(_){}
    if(this.hud&&this.cfg.showHUD)this._renderHUD(ping,cpu,gpu);
  }
  _spawnStars(){
    this.stars=this.stars.filter(s=>s.burst);
    const W=this.canvas.width,H=this.canvas.height,n=this.cfg.starCount;
    for(let i=0;i<n;i++){
      const layer=Math.floor(Math.random()*3); 
      this.stars.push({
        x:Math.random()*W,y:Math.random()*H,
        dvx:(Math.random()-.5)*this.SPEED,dvy:(Math.random()-.5)*this.SPEED,
        vx:(Math.random()-.5)*this.SPEED,  vy:(Math.random()-.5)*this.SPEED,
        r:0.3+layer*0.3+Math.random()*0.9,
        alpha:.25+Math.random()*.75,
        phase:Math.random()*Math.PI*2,
        layer, burst:false, life:1,
        trail:[],
      });
    }
  }

  _initOrbitStars(){
    this.orbitStars=[];
    const n=Math.max(0,Math.round(this.cfg.orbitCount));
    for(let i=0;i<n;i++)this.orbitStars.push({angle:(i/n)*Math.PI*2,speed:.012+Math.random()*.016,radius:22+Math.random()*12,r:.5+Math.random()*.7,alpha:.5+Math.random()*.5,phase:Math.random()*Math.PI*2,rx:1+Math.random()*.25,ry:1+Math.random()*.25});
  }

  _initNebulaClouds(){
    this.nebulaClouds=[];
    const W=this.canvas?.width||window.innerWidth,H=this.canvas?.height||window.innerHeight;
    for(let i=0;i<4;i++)this.nebulaClouds.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.14,vy:(Math.random()-.5)*.11,r:160+Math.random()*180,alpha:.035+Math.random()*.03,hue:Math.random()*30-15});
  }
  _scheduleSupernova(){

    const delay=45*60000+Math.random()*30*60000;
    this.novaTimer=setTimeout(()=>{this._triggerSupernova();if(this.cfg.supernova)this._scheduleSupernova();},delay);
  }
  _triggerSupernova(){
    if(this.supernovaState)return;
    const candidates=this.stars.filter(s=>!s.burst);
    if(!candidates.length)return;
    const star=candidates[Math.floor(Math.random()*candidates.length)];
    this.supernovaState={x:star.x,y:star.y,phase:0,radius:star.r,shockR:0,alpha:1,blasted:false};
    star.vx=0;star.vy=0;
  }
  _startPulse(){
    this.pulseInterval=setInterval(()=>{
      const W=this.canvas?.width||window.innerWidth,H=this.canvas?.height||window.innerHeight;
      this.pulses.push({x:W/2,y:H/2,r:0,maxR:Math.max(W,H)*.55,alpha:.22,dr:2.5,dA:.0022});
      if(this.pulses.length>4)this.pulses.shift();
    },4500);
  }
  _scheduleShooter(){
    const base=Math.max(1000,this.cfg.shootFreq);
    this._shootTimer=setTimeout(()=>{
      if(this.cfg.cometShower)this._launchCometShower();
      else this._launchShooter();
      this._scheduleShooter();
    },base*.5+Math.random()*base);
  }
  _launchShooter(){
    const W=this.canvas.width,H=this.canvas.height,ft=Math.random()>.4;
    const sx=ft?Math.random()*W*.7:-10,sy=ft?-10:Math.random()*H*.4;
    const a=ft?(30+Math.random()*35)*(Math.PI/180):(12+Math.random()*28)*(Math.PI/180),sp=5+Math.random()*6;
    this.shooters.push({x:sx,y:sy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,gravity:.03+Math.random()*.03,life:1,dL:.011+Math.random()*.009,trail:[]});
  }
  _launchCometShower(){
    const n=Math.max(2,Math.round(this.cfg.cometCount));
    for(let i=0;i<n;i++)setTimeout(()=>this._launchShooter(),i*200+Math.random()*400);
  }
  _hookMessageSend(){
    if(!this.cfg.messageBurst)return;
    try{
      const MA=BdApi.findModuleByProps?.('sendMessage','editMessage');
      if(!MA)return;
      this._origSend=MA.sendMessage;
      MA.sendMessage=(...args)=>{this._onMessageSent();return this._origSend.apply(MA,args);};
      this._MA=MA;
    }catch(_){}
  }
  _unhookMessageSend(){
    try{if(this._MA&&this._origSend){this._MA.sendMessage=this._origSend;}}catch(_){}
    this._MA=null;this._origSend=null;
  }
  _onMessageSent(){
    if(!this.cfg.messageBurst)return;
    const inp=document.querySelector('[class*="textArea-"]');
    if(!inp)return;
    const rect=inp.getBoundingClientRect();
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    for(let i=0;i<10;i++){  
      const a=Math.random()*Math.PI*2,sp=1.2+Math.random()*2.4;
      this.stars.push({x:cx+(Math.random()-.5)*20,y:cy+(Math.random()-.5)*10,dvx:Math.cos(a)*this.SPEED,dvy:Math.sin(a)*this.SPEED,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:.3+Math.random()*.6,alpha:1,phase:0,layer:2,trail:[],burst:true,life:1.2});
    }
    this.ripples.push({x:cx,y:cy,r:0,maxR:90,alpha:.45,dr:3.5,dA:.016});

    if(this.stars.length>this.cfg.starCount+50)this.stars=this.stars.slice(-this.cfg.starCount);
  }
  _onKeyDown(e){
    if(e.key==='Shift'&&this.cfg.hyperdrive&&!this.hyperActive){
      this.hyperActive=true;
      const mx=this.mouse.x,my=this.mouse.y;
      for(const s of this.stars){const dx=s.x-mx,dy=s.y-my,d=Math.sqrt(dx*dx+dy*dy)||1,f=2.6/(d*.01+1);s.vx+=(dx/d)*f;s.vy+=(dy/d)*f;}
      this.ripples.push({x:mx,y:my,r:0,maxR:200,alpha:.45,dr:5.5,dA:.009});
    }
    if((e.key==='t'||e.key==='T')&&this.cfg.timeWarp)    this.timeScale=0.10;
    if((e.key==='g'||e.key==='G')&&this.cfg.reverseGrav)  this.reverseGravity=true;
    if(e.key==='Control'&&this.cfg.starPainting)           this.ctrlPainting=true;
  }
  _onKeyUp(e){
    if(e.key==='Shift')   this.hyperActive=false;
    if(e.key==='t'||e.key==='T') this.timeScale=1;
    if(e.key==='g'||e.key==='G') this.reverseGravity=false;
    if(e.key==='Control') this.ctrlPainting=false;
  }
  _onMouseDown(e){if(e.button===2&&this.cfg.gravityGun){this.rightDrag={x:e.clientX,y:e.clientY};}}
  _onMouseUp(e){if(e.button===2)this.rightDrag=null;}
  _onMouseMove(e){this.mouse.x=e.clientX;this.mouse.y=e.clientY;if(this.rightDrag){this.rightDrag.x=e.clientX;this.rightDrag.y=e.clientY;}}

  _onMouseClick(e){
    const now=Date.now();if(now-this.lastClick<5000)return;this.lastClick=now;
    if(this.ripples.length<5)this.ripples.push({x:e.clientX,y:e.clientY,r:0,maxR:70+Math.random()*40,alpha:.55,dr:3,dA:.022});
    for(let i=0;i<5;i++){const a=Math.random()*Math.PI*2,sp=.8+Math.random()*1.4;this.stars.push({x:e.clientX,y:e.clientY,dvx:Math.cos(a)*this.SPEED,dvy:Math.sin(a)*this.SPEED,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,r:.3+Math.random()*.6,alpha:.9,phase:0,layer:2,trail:[],burst:true,life:1});}
    if(this.stars.length>this.cfg.starCount+80)this.stars=this.stars.slice(-this.cfg.starCount);
  }

  _onDblClick(e){
    if(!this.cfg.blackHole)return;
    const now=Date.now();if(now-this.lastDblClick<8000)return;this.lastDblClick=now;
    this.blackHoles.push({x:e.clientX,y:e.clientY,life:3.5,exploded:false});
  }

  _onWindowResize(){if(!this.canvas)return;this.canvas.width=window.innerWidth;this.canvas.height=window.innerHeight;this._spawnStars();this._initNebulaClouds();}
  _buildGrid(){
    const g=Object.create(null),cs=this.CELL_SIZE;
    for(let i=0;i<this.stars.length;i++){const s=this.stars[i],k=((s.x/cs|0)<<16)|(s.y/cs|0);if(!g[k])g[k]=[];g[k].push(i);}
    return g;
  }
  _getNeighbors(g,cx,cy){const nb=[];for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){const c=g[((cx+ox)<<16)|(cy+oy)];if(c)for(let i=0;i<c.length;i++)nb.push(c[i]);}return nb;}

  /* ── VISIBILITY FIX ──
     When Discord goes to background, rAF pauses but forces
     can still pile up. On return, all that momentum fires at
     once = stars shoot to corners + lag spike.
     Fix: pause loop when hidden, reset physics on resume,
     cap delta so a long absence can't cause a physics explosion.
  ── */
  _onVisibilityChange(){
    if(document.hidden){
      this._paused=true;
      cancelAnimationFrame(this.raf);
      this.raf=null;
    } else {
      this._paused=false;
      this._resetStarVelocities();
      this.lastFrame=0; 
      this.raf=requestAnimationFrame(t=>this._loop(t));
    }
  }

  _resetStarVelocities(){
    const W=this.canvas?.width||window.innerWidth;
    const H=this.canvas?.height||window.innerHeight;
    for(const s of this.stars){

      const sp=Math.sqrt(s.vx*s.vx+s.vy*s.vy);
      if(sp>this.SPEED*2.5){
        s.vx=(s.vx/sp)*this.SPEED*(0.4+Math.random()*0.6);
        s.vy=(s.vy/sp)*this.SPEED*(0.4+Math.random()*0.6);
      }

      const ex=Math.min(s.x,W-s.x);
      const ey=Math.min(s.y,H-s.y);
      if(ex<50||ey<50){
        s.x=W*0.15+Math.random()*W*0.7;
        s.y=H*0.15+Math.random()*H*0.7;
        s.vx=(Math.random()-.5)*this.SPEED;
        s.vy=(Math.random()-.5)*this.SPEED;
      }
    }

    this.blackHoles=[];
    this.hyperActive=false;
    this.reverseGravity=false;
    this.rightDrag=null;
    this.timeScale=1;
  }

  _loop(ts){
    this.raf=requestAnimationFrame(t=>this._loop(t));

    if(this._paused||document.hidden)return;

    if(this.lastFrame===0||ts-this.lastFrame>200){
      this.lastFrame=ts;
      return; 
    }
    const d=ts-this.lastFrame;if(d<this.FRAME_MS)return;
    this.lastFrame=ts-(d%this.FRAME_MS);
    if(this.cfg.autoTune){
      this.fpsFrames++;
      if(ts-this.fpsTimer>3000){
        this.actualFPS=this.fpsFrames*1000/(ts-this.fpsTimer);
        this.fpsTimer=ts;this.fpsFrames=0;
        if(this.actualFPS<this.cfg.fps*0.78&&this.stars.filter(s=>!s.burst).length>40){
          this.cfg.starCount=Math.max(40,this.cfg.starCount-10);this._spawnStars();
        }
      }
    }
    this._update();this._draw();
  }
  _update(){
    const now=performance.now();
    const W=this.canvas.width,H=this.canvas.height,mx=this.mouse.x,my=this.mouse.y;
    const cd=this.CURSOR_DIST,rd=this.REPULSE_DIST,rd2=rd*rd,cs=this.CELL_SIZE;
    const sm=this._statusModifiersCached(now);  
    const grid=this._buildGrid();
    this._frameGrid=grid;  
    const ts=this.timeScale;
    for(let i=this.stars.length-1;i>=0;i--){
      const s=this.stars[i];
      const dx=mx-s.x,dy=my-s.y,dist=Math.sqrt(dx*dx+dy*dy);
      let damp=.993;
      if(dist<cd&&dist>0){const f=(1-dist/cd)*this.CURSOR_FORCE;s.vx+=(dx/dist)*f;s.vy+=(dy/dist)*f;damp=this.CURSOR_RELEASE;}
      const nb=this._getNeighbors(grid,(s.x/cs)|0,(s.y/cs)|0);
      for(let ni=0;ni<nb.length;ni++){const j=nb[ni];if(j===i)continue;const sj=this.stars[j],rx=s.x-sj.x,ry=s.y-sj.y,r2=rx*rx+ry*ry;if(r2<rd2&&r2>0){const r=Math.sqrt(r2),f=(1-r/rd)*this.REPULSE_FORCE;s.vx+=(rx/r)*f;s.vy+=(ry/r)*f;}}
      if(this.rightDrag){const gx=this.rightDrag.x,gy=this.rightDrag.y,gdx=gx-s.x,gdy=gy-s.y,gd=Math.sqrt(gdx*gdx+gdy*gdy)||1,gf=Math.min(1.8,400/gd)*0.04;s.vx+=(gdx/gd)*gf;s.vy+=(gdy/gd)*gf;}
      for(const bh of this.blackHoles){if(bh.life>0){const bdx=bh.x-s.x,bdy=bh.y-s.y,bd=Math.sqrt(bdx*bdx+bdy*bdy)||1;if(bd<250){const bf=(1-bd/250)*0.06;s.vx+=(bdx/bd)*bf;s.vy+=(bdy/bd)*bf;}}}
      s.vx*=sm.sm;s.vy*=sm.sm;
      s.vx+=(s.dvx-s.vx)*.004;s.vy+=(s.dvy-s.vy)*.004;
      s.x+=s.vx*ts;s.y+=s.vy*ts;
      if(this.reverseGravity)s.vy-=0.012*ts;
      if(s.x<-10)s.x=W+10;if(s.x>W+10)s.x=-10;if(s.y<-10)s.y=H+10;if(s.y>H+10)s.y=-10;
      s.vx*=damp;s.vy*=damp;
      const sp=Math.sqrt(s.vx*s.vx+s.vy*s.vy),maxSp=this.hyperActive?5.5:2.2;
      if(sp>maxSp){s.vx=(s.vx/sp)*maxSp;s.vy=(s.vy/sp)*maxSp;}
      s.phase+=.02*ts;s.alpha=(sm.am||1)*(.25+.75*((Math.sin(s.phase)+1)*.5));
      if(this.cfg.starTrails){s.trail=s.trail||[];s.trail.push({x:s.x,y:s.y,a:s.alpha*.55});if(s.trail.length>9)s.trail.shift();for(const t of s.trail)t.a*=.86;}
      if(s.burst){s.life-=.016*ts;s.alpha=Math.max(0,s.life*.85);if(s.life<=0){this.stars.splice(i,1);continue;}}
    }
    if(this.ctrlPainting){
      if(this.paintCooldown>0){this.paintCooldown--;}
      else if(this.stars.filter(s=>s.isPaint).length<40){
        this.stars.push({x:mx+(Math.random()-.5)*12,y:my+(Math.random()-.5)*12,dvx:(Math.random()-.5)*this.SPEED,dvy:(Math.random()-.5)*this.SPEED,vx:(Math.random()-.5)*this.SPEED,vy:(Math.random()-.5)*this.SPEED,r:.4+Math.random()*1,alpha:.9,phase:0,layer:1,trail:[],burst:true,life:2.5,isPaint:true});
        this.paintCooldown=4;
      }
    }
    for(let i=this.shooters.length-1;i>=0;i--){
      const sh=this.shooters[i];
      sh.trail.push({x:sh.x,y:sh.y,a:sh.life*.72,r:sh.life*.85});
      sh.vy+=sh.gravity*(this.reverseGravity?-1:1)*ts;sh.x+=sh.vx*ts;sh.y+=sh.vy*ts;sh.life-=sh.dL*ts;
      for(let j=sh.trail.length-1;j>=0;j--){sh.trail[j].a-=.055;sh.trail[j].r*=.93;if(sh.trail[j].a<=0)sh.trail.splice(j,1);}
      if(sh.life<=0&&sh.trail.length===0)this.shooters.splice(i,1);
    }
    for(const os of this.orbitStars){os.angle+=os.speed*ts;os.phase+=.03*ts;os.alpha=.4+.6*((Math.sin(os.phase)+1)*.5);}
    if(this.cfg.nebulaClouds){
      for(const nc of this.nebulaClouds){nc.x+=nc.vx*ts;nc.y+=nc.vy*ts;if(nc.x<-nc.r)nc.x=W+nc.r;if(nc.x>W+nc.r)nc.x=-nc.r;if(nc.y<-nc.r)nc.y=H+nc.r;if(nc.y>H+nc.r)nc.y=-nc.r;}
    }
    if(this.cfg.pulsarBeam)this.pulsarAngle=(this.pulsarAngle||0)+.008*ts;
    if(this.cfg.aurora)this.auroraOffset=(this.auroraOffset||0)+.003*ts;
    if(this.supernovaState){
      const sv=this.supernovaState;sv.phase+=.018*ts;
      if(sv.phase<1)sv.radius=1.5+sv.phase*10;
      else if(sv.phase<1.4){sv.radius=12+(sv.phase-1)*80;sv.alpha=1;}
      else if(sv.phase<4){
        sv.shockR+=9*ts;sv.alpha=Math.max(0,1-(sv.phase-1.4)/2.6);
        if(!sv.blasted&&sv.phase>1.45){sv.blasted=true;for(const s of this.stars){const dx=s.x-sv.x,dy=s.y-sv.y,d=Math.sqrt(dx*dx+dy*dy)||1;if(d<350){const f=(1-d/350)*5;s.vx+=(dx/d)*f;s.vy+=(dy/d)*f;}}}
      }else{this.supernovaState=null;}
    }
    for(let i=this.blackHoles.length-1;i>=0;i--){
      const bh=this.blackHoles[i];bh.life-=.016*ts;
      if(bh.life<=0&&!bh.exploded){bh.exploded=true;for(const s of this.stars){const dx=s.x-bh.x,dy=s.y-bh.y,d=Math.sqrt(dx*dx+dy*dy)||1,f=3.5/(d*.008+1);s.vx+=(dx/d)*f;s.vy+=(dy/d)*f;}this.ripples.push({x:bh.x,y:bh.y,r:0,maxR:260,alpha:.6,dr:6.5,dA:.007});}
      if(bh.life<-1.5)this.blackHoles.splice(i,1);
    }
    for(let i=this.pulses.length-1;i>=0;i--){const p=this.pulses[i];p.r+=p.dr*ts;p.alpha-=p.dA*ts;if(p.alpha<=0)this.pulses.splice(i,1);}
    for(let i=this.ripples.length-1;i>=0;i--){const rp=this.ripples[i];rp.r+=rp.dr*ts;rp.alpha-=rp.dA*ts;if(rp.alpha<=0)this.ripples.splice(i,1);}
  }
  _draw(){
    const ctx=this.ctx,W=this.canvas.width,H=this.canvas.height;
    const stars=this.stars,mx=this.mouse.x,my=this.mouse.y;
    const cd=this.CONNECT_DIST,cd2=cd*cd,curd=this.CURSOR_DIST,cs=this.CELL_SIZE;
    const[ar,ag,ab]=this._accentRGB,[sr,sg,sb]=this._starRGB;

    ctx.clearRect(0,0,W,H);
    if(this.cfg.nebulaClouds){
      this._resetShadow();
      for(const nc of this.nebulaClouds){
        const gr=ctx.createRadialGradient(nc.x,nc.y,0,nc.x,nc.y,nc.r);
        gr.addColorStop(0,`rgba(${Math.min(255,ar+nc.hue|0)},${ag},${ab},${nc.alpha})`);
        gr.addColorStop(.5,`rgba(${ar},${ag},${Math.min(255,ab+20)},${(nc.alpha*.5).toFixed(3)})`);
        gr.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=gr;ctx.beginPath();ctx.arc(nc.x,nc.y,nc.r,0,Math.PI*2);ctx.fill();
      }
    }
    if(this.cfg.aurora){
      this._resetShadow();
      const t=this.auroraOffset,aH=H*.20;
      const aGrad=ctx.createLinearGradient(0,0,W,0);
      aGrad.addColorStop(0,'rgba(0,0,0,0)');
      aGrad.addColorStop(.2+Math.sin(t)*.08,`rgba(${ar},${ag},${ab},${(.05+Math.sin(t*1.3)*.02).toFixed(3)})`);
      aGrad.addColorStop(.5+Math.cos(t*.7)*.08,`rgba(${Math.min(255,ar+20)},${ag},${Math.min(255,ab+50)},${(.07+Math.cos(t)*.02).toFixed(3)})`);
      aGrad.addColorStop(.8+Math.sin(t*.5)*.08,`rgba(${ar},${ag},${ab},${(.05+Math.sin(t*1.7)*.02).toFixed(3)})`);
      aGrad.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=aGrad;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(W,0);
      const steps=18;
      ctx.lineTo(W,aH*(0.6+Math.sin(t*.8)*.2));
      for(let i=steps;i>=0;i--){const x=(i/steps)*W,y=aH*(.5+Math.sin(t+i*.4)*.2+Math.cos(t*.7+i*.3)*.15);ctx.lineTo(x,y);}
      ctx.closePath();ctx.fill();
    }
    if(this.cfg.gridWarp){
      this._resetShadow();
      const spacing=65,cols=Math.ceil(W/spacing)+1,rows=Math.ceil(H/spacing)+1;
      ctx.strokeStyle=`rgba(${ar},${ag},${ab},0.045)`;ctx.lineWidth=0.5;
      const wp=(x,y)=>{const dx=x-mx,dy=y-my,d=Math.sqrt(dx*dx+dy*dy),f=Math.min(55,2800/(d+1));return{x:x-(dx/(d+1))*f,y:y-(dy/(d+1))*f};};
      for(let row=0;row<rows;row++){const y=row*spacing;ctx.beginPath();for(let col=0;col<cols;col++){const p=wp(col*spacing,y);col===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y);}ctx.stroke();}
      for(let col=0;col<cols;col++){const x=col*spacing;ctx.beginPath();for(let row=0;row<rows;row++){const p=wp(x,row*spacing);row===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y);}ctx.stroke();}
    }
    if(this.cfg.pulsarBeam){
      this._resetShadow();
      const cx=W/2,cy=H/2,len=Math.max(W,H)*1.1;
      for(let i=0;i<2;i++){
        const a=this.pulsarAngle+i*Math.PI;
        const ex=cx+Math.cos(a)*len,ey=cy+Math.sin(a)*len;
        const g=ctx.createLinearGradient(cx,cy,ex,ey);
        g.addColorStop(0,`rgba(${ar},${ag},${ab},0.10)`);
        g.addColorStop(.25,`rgba(${ar},${ag},${ab},0.05)`);
        g.addColorStop(1,'rgba(0,0,0,0)');
        ctx.strokeStyle=g;ctx.lineWidth=4;
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(ex,ey);ctx.stroke();
      }
    }
    this._resetShadow();
    for(const p of this.pulses){ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.strokeStyle=`rgba(${ar},${ag},${ab},${p.alpha.toFixed(3)})`;ctx.lineWidth=1+(1-p.r/p.maxR)*1.5;ctx.stroke();}
    this._resetShadow();
    for(const rp of this.ripples){
      ctx.strokeStyle=`rgba(${ar},${ag},${ab},${(rp.alpha*.6).toFixed(2)})`;ctx.lineWidth=1.6*(1-rp.r/rp.maxR)+0.4;
      ctx.beginPath();ctx.arc(rp.x,rp.y,rp.r,0,Math.PI*2);ctx.stroke();
      if(rp.r>18){ctx.strokeStyle=`rgba(${ar},${ag},${ab},${(rp.alpha*.24).toFixed(2)})`;ctx.lineWidth=0.6;ctx.beginPath();ctx.arc(rp.x,rp.y,rp.r*.5,0,Math.PI*2);ctx.stroke();}
    }
    this._resetShadow();
    for(const bh of this.blackHoles){
      if(bh.life>0){
        const a=Math.max(0,bh.life/3.5);
        ctx.globalAlpha=a;
        ctx.strokeStyle=`rgba(${ar},${ag},${ab},${a.toFixed(2)})`;ctx.lineWidth=1.5;
        ctx.beginPath();ctx.arc(bh.x,bh.y,18,0,Math.PI*2);ctx.stroke();
        ctx.beginPath();ctx.arc(bh.x,bh.y,10,0,Math.PI*2);ctx.stroke();
        ctx.fillStyle='rgba(0,0,0,0.85)';ctx.beginPath();ctx.arc(bh.x,bh.y,7,0,Math.PI*2);ctx.fill();
        this._resetShadow();
      }
    }
    if(this.cfg.starTrails){
      this._resetShadow();
      for(const s of stars){
        if(!s.trail?.length)continue;
        for(let ti=0;ti<s.trail.length;ti++){
          const t=s.trail[ti];if(t.a<.01)continue;
          const prog=ti/s.trail.length;
          ctx.globalAlpha=t.a*prog;
          ctx.fillStyle=`rgba(${sr},${sg},${sb},1)`;
          ctx.beginPath();ctx.arc(t.x,t.y,Math.max(.1,s.r*prog*.7),0,Math.PI*2);ctx.fill();
        }
      }
      this._resetShadow();
    }
    this._resetShadow();
    ctx.lineWidth=0.55;
    const grid=this._frameGrid||this._buildGrid(); 
    for(let i=0;i<stars.length;i++){
      const si=stars[i];
      const ls=[.28,.6,1][si.layer||0];
      const six=si.x+(mx-W/2)*ls*.018,siy=si.y+(my-H/2)*ls*.018;
      const nb=this._getNeighbors(grid,(si.x/cs)|0,(si.y/cs)|0);
      for(let ni=0;ni<nb.length;ni++){
        const j=nb[ni];if(j<=i)continue;
        const sj=stars[j],lj=[.28,.6,1][sj.layer||0];
        const sjx=sj.x+(mx-W/2)*lj*.018,sjy=sj.y+(my-H/2)*lj*.018;
        const dx=six-sjx,dy=siy-sjy,d2=dx*dx+dy*dy;
        if(d2<cd2){const t=1-Math.sqrt(d2)/cd;ctx.strokeStyle=`rgba(${ar},${ag},${ab},${(t*t*.44*Math.min(si.alpha,sj.alpha)).toFixed(2)})`;ctx.beginPath();ctx.moveTo(six,siy);ctx.lineTo(sjx,sjy);ctx.stroke();}
      }
    }
    this._resetShadow();
    for(const s of stars){
      const ls=[.28,.6,1][s.layer||0];
      const sx=s.x+(mx-W/2)*ls*.018,sy=s.y+(my-H/2)*ls*.018;
      const dx=sx-mx,dy=sy-my,d=Math.sqrt(dx*dx+dy*dy);
      if(d<curd){const t=1-d/curd;ctx.strokeStyle=`rgba(${Math.min(255,ar+40)},${Math.min(255,ag+55)},${Math.min(255,ab+80)},${(t*.62*s.alpha).toFixed(2)})`;ctx.lineWidth=t*1.4;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(mx,my);ctx.stroke();}
    }
    this._resetShadow();
    ctx.shadowBlur=5;ctx.shadowColor=`rgba(${sr},${sg},${sb},0.55)`;
    for(const s of stars){
      const ls=[.28,.6,1][s.layer||0];
      const sx=s.x+(mx-W/2)*ls*.018,sy=s.y+(my-H/2)*ls*.018;
      ctx.globalAlpha=s.alpha;ctx.fillStyle=`rgba(${sr},${sg},${sb},1)`;
      ctx.beginPath();ctx.arc(sx,sy,s.r,0,Math.PI*2);ctx.fill();
    }
    this._resetShadow();
    for(const sh of this.shooters){
      for(let j=0;j<sh.trail.length;j++){
        const tp=sh.trail[j];if(tp.a<=0||tp.r<=0.05)continue;
        const prog=j/sh.trail.length;
        ctx.globalAlpha=Math.min(.82,tp.a*(0.1+prog*.9));
        ctx.fillStyle=`rgba(${sr},${sg},${sb},1)`;
        ctx.beginPath();ctx.arc(tp.x,tp.y,Math.min(1.4,tp.r*(0.12+prog*.88)),0,Math.PI*2);ctx.fill();
      }
      if(sh.life>0){
        ctx.globalAlpha=sh.life*.88;ctx.shadowBlur=8;ctx.shadowColor=`rgba(${ar},${ag},${ab},0.7)`;
        ctx.fillStyle=`rgba(${Math.min(255,sr+60)},${Math.min(255,sg+60)},${Math.min(255,sb+45)},1)`;
        ctx.beginPath();ctx.arc(sh.x,sh.y,Math.min(1.8,.8+sh.life*.8),0,Math.PI*2);ctx.fill();
        this._resetShadow();
      }
    }
    if(this.supernovaState){
      this._resetShadow();
      const sv=this.supernovaState;
      ctx.globalAlpha=sv.alpha;
      ctx.shadowBlur=28;ctx.shadowColor=`rgba(${ar},${ag},${ab},1)`;
      ctx.fillStyle=`rgba(255,230,238,1)`;
      ctx.beginPath();ctx.arc(sv.x,sv.y,sv.radius,0,Math.PI*2);ctx.fill();
      if(sv.shockR>0){
        this._resetShadow();ctx.globalAlpha=sv.alpha*.55;
        ctx.strokeStyle=`rgba(${ar},${ag},${ab},${sv.alpha.toFixed(2)})`;ctx.lineWidth=2.5;
        ctx.beginPath();ctx.arc(sv.x,sv.y,sv.shockR,0,Math.PI*2);ctx.stroke();
        ctx.strokeStyle=`rgba(${Math.min(255,ar+50)},${ag},${ab},${(sv.alpha*.4).toFixed(2)})`;ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(sv.x,sv.y,sv.shockR*1.15,0,Math.PI*2);ctx.stroke();
      }
      this._resetShadow();
    }
    this._resetShadow();
    const av=this._getAvatarCenterCached(performance.now());
    if(av&&this.orbitStars.length>0){
      const{x:ax,y:ay,r:avR}=av,orR=avR+14;
      ctx.beginPath();ctx.arc(ax,ay,orR,0,Math.PI*2);
      ctx.strokeStyle=`rgba(${ar},${ag},${ab},0.10)`;ctx.lineWidth=0.7;ctx.stroke();
      ctx.shadowBlur=6;ctx.shadowColor=`rgba(${sr},${sg},${sb},0.7)`;
      for(let i=0;i<this.orbitStars.length;i++){
        const os=this.orbitStars[i];
        const px=ax+Math.cos(os.angle)*orR*os.rx,py=ay+Math.sin(os.angle)*orR*os.ry;
        ctx.globalAlpha=os.alpha;ctx.fillStyle=`rgba(${sr},${sg},${sb},1)`;
        ctx.beginPath();ctx.arc(px,py,os.r,0,Math.PI*2);ctx.fill();
        const next=this.orbitStars[(i+1)%this.orbitStars.length];
        const npx=ax+Math.cos(next.angle)*orR*next.rx,npy=ay+Math.sin(next.angle)*orR*next.ry;
        ctx.shadowBlur=0;ctx.strokeStyle=`rgba(${ar},${ag},${ab},${(Math.min(os.alpha,next.alpha)*.17).toFixed(2)})`;
        ctx.lineWidth=0.4;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(npx,npy);ctx.stroke();
        ctx.shadowBlur=6;
      }
    }
    this._resetShadow();
  }
};
