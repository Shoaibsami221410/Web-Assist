export function Caveman404Scene() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] select-none" aria-hidden="true">
      <style>{`
        @keyframes cavemanJump {
          0%, 24% { transform: translateY(0px) scale(1); }
          30% { transform: translateY(6px) scale(1.03, 0.96); }
          38%, 68% { transform: translateY(-74px) scale(1); }
          78% { transform: translateY(4px) scale(1.02, 0.97); }
          84%, 100% { transform: translateY(0px) scale(1); }
        }
        @keyframes cavemanNormalPose {
          0%, 34%, 76%, 100% { opacity: 1; }
          35%, 75% { opacity: 0; }
        }
        @keyframes cavemanLeapPose {
          0%, 34%, 76%, 100% { opacity: 0; }
          35%, 45%, 64%, 75% { opacity: 1; }
          46%, 63% { opacity: 0; }
        }
        @keyframes cavemanZapPose {
          0%, 45%, 64%, 100% { opacity: 0; }
          46%, 49%, 52%, 55%, 58%, 61% { opacity: 1; transform: translate(0, 0); }
          47.5%, 53.5%, 59.5% { opacity: 1; transform: translate(-3px, 1px); }
          50.5%, 56.5%, 62.5% { opacity: 1; transform: translate(3px, -1px); }
        }
        @keyframes zapGlow {
          0%, 45%, 64%, 100% { opacity: 0; }
          46%, 50%, 54%, 58%, 62% { opacity: 1; }
          48%, 52%, 56%, 60% { opacity: 0.35; }
        }
        @keyframes shadowScale {
          0%, 24%, 84%, 100% { transform: scaleX(1); opacity: 0.9; }
          38%, 68% { transform: scaleX(0.55); opacity: 0.45; }
        }
        @keyframes wireFlash {
          0%, 45%, 64%, 100% { stroke: #1A1A1A; }
          46%, 50%, 54%, 58%, 62% { stroke: #FACC15; }
          48%, 52%, 56%, 60% { stroke: #1A1A1A; }
        }
        @keyframes leftWireWhip {
          0%, 43%, 68%, 100% { transform: rotate(0deg); }
          48%, 60% { transform: rotate(-16deg); }
        }
        .cm-body {
          animation: cavemanJump 3.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          transform-origin: 270px 260px;
        }
        .cm-standing {
          animation: cavemanNormalPose 3.6s steps(1, end) infinite;
        }
        .cm-leaping {
          animation: cavemanLeapPose 3.6s steps(1, end) infinite;
        }
        .cm-zapped {
          animation: cavemanZapPose 3.6s linear infinite;
        }
        .cm-glow {
          animation: zapGlow 3.6s linear infinite;
        }
        .cm-shadow {
          animation: shadowScale 3.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          transform-origin: 270px 294px;
        }
        .cm-wire-right {
          animation: wireFlash 3.6s linear infinite;
        }
        .cm-wire-left {
          animation: leftWireWhip 3.6s ease-in-out infinite;
          transform-origin: 145px 292px;
        }
        @media (prefers-reduced-motion: reduce) {
          .cm-body, .cm-standing, .cm-leaping, .cm-zapped, .cm-glow, .cm-shadow, .cm-wire-right, .cm-wire-left {
            animation: none !important;
          }
          .cm-standing { opacity: 1 !important; }
          .cm-leaping, .cm-zapped, .cm-glow { opacity: 0 !important; }
        }
      `}</style>

      <svg
        viewBox="0 0 540 315"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Animated caveman getting zapped by a disconnected cable"
      >
        {/* Left green foliage */}
        <g>
          <path
            d="M52 294 C52 272 72 260 88 268 C94 252 118 250 128 266 C140 264 150 276 150 294 Z"
            fill="#2FB62D"
          />
          <path
            d="M74 294 C74 280 86 272 98 278 C105 268 122 270 128 282 C136 282 142 287 142 294 Z"
            fill="#248F22"
          />
          <path
            d="M154 294 C154 281 168 275 178 281 C186 276 198 282 198 294 Z"
            fill="#39AC31"
          />
        </g>

        {/* Left stacked stone cairn */}
        <g>
          {/* Base stone */}
          <path
            d="M90 294 C90 245 104 202 124 202 C144 202 156 245 156 294 Z"
            fill="#E2E4E6"
          />
          <path
            d="M124 202 C140 202 154 245 156 294 L142 294 C140 250 132 212 124 202 Z"
            fill="#FDE047"
            className="cm-glow"
            opacity="0"
          />
          {/* Horizontal slab */}
          <rect x="76" y="168" width="94" height="36" rx="18" fill="#D8DADF" />
          {/* Middle small stone */}
          <rect x="108" y="152" width="38" height="17" rx="8.5" fill="#E8EAEC" />
          {/* Top upright pebble */}
          <path
            d="M104 152 C100 132 102 114 115 114 C128 114 132 132 128 152 Z"
            fill="#D8DADF"
          />
          {/* Small ground pebbles */}
          <ellipse cx="48" cy="291" rx="9" ry="6" fill="#D8DADF" />
          <ellipse cx="164" cy="292" rx="6" ry="4" fill="#C9CCD1" />
        </g>

        {/* Right green foliage */}
        <g>
          <path
            d="M366 294 C366 276 380 264 396 270 C406 258 424 264 428 294 Z"
            fill="#2FB62D"
          />
          <path
            d="M466 294 C466 280 480 274 490 281 C498 276 508 282 508 294 Z"
            fill="#39AC31"
          />
        </g>

        {/* Right tall monolith rock */}
        <g>
          <path
            d="M388 294 C388 188 400 94 438 94 C476 94 486 188 486 294 Z"
            fill="#E6E8EA"
          />
          {/* Subtle rock highlight */}
          <path
            d="M388 294 C388 192 400 100 432 95 C414 114 404 198 404 294 Z"
            fill="#D8DADF"
            opacity="0.6"
          />
          {/* Electric yellow bounce light on monolith */}
          <path
            d="M388 294 C388 194 400 106 426 98 C406 122 398 202 398 294 Z"
            fill="#FDE047"
            className="cm-glow"
            opacity="0"
          />
          {/* Small pebbles */}
          <ellipse cx="388" cy="291" rx="11" ry="7" fill="#D8DADF" />
          <ellipse cx="496" cy="292" rx="7" ry="4.5" fill="#D8DADF" />
        </g>

        {/* Left unplugged cable on ground */}
        <g className="cm-wire-left">
          <path d="M150 292 L248 292" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" />
          {/* Plug tip */}
          <rect x="242" y="288" width="14" height="8" rx="2" fill="#1A1A1A" />
          <path d="M256 290 L264 290 M256 294 L264 294" stroke="#1A1A1A" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Caveman ground shadow */}
        <ellipse cx="270" cy="294" rx="44" ry="7" fill="#E4E6E8" className="cm-shadow" />

        {/* Animated Caveman */}
        <g className="cm-body">
          {/* === POSE 1: STANDING & CHEWING WIRE === */}
          <g className="cm-standing">
            {/* Legs */}
            <rect x="249" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
            <rect x="277" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
            {/* Feet */}
            <ellipse cx="253" cy="290" rx="11" ry="5.5" fill="#F9C79B" />
            <ellipse cx="287" cy="290" rx="11" ry="5.5" fill="#F9C79B" />

            {/* Arms down */}
            <path d="M236 205 C224 222 224 242 232 254" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
            <path d="M304 205 C316 222 316 242 308 254" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />

            {/* Spotted orange tunic */}
            <path d="M236 196 L304 190 L306 258 C286 264 254 264 234 258 Z" fill="#F59B1A" />
            <circle cx="252" cy="212" r="5" fill="#D97706" />
            <circle cx="274" cy="206" r="4" fill="#D97706" />
            <circle cx="292" cy="222" r="5.5" fill="#D97706" />
            <circle cx="262" cy="236" r="6" fill="#D97706" />
            <circle cx="284" cy="245" r="4.5" fill="#D97706" />
            <circle cx="245" cy="246" r="4" fill="#D97706" />

            {/* Head + Ears */}
            <circle cx="242" cy="166" r="7" fill="#F9C79B" />
            <circle cx="298" cy="166" r="7" fill="#F9C79B" />
            <rect x="246" y="138" width="48" height="50" rx="22" fill="#F9C79B" />

            {/* Hair */}
            <path
              d="M244 156 C244 134 258 124 272 128 C282 122 296 134 296 156 C288 148 254 148 244 156 Z"
              fill="#59341D"
            />
            {/* Full Beard */}
            <path
              d="M244 166 C242 194 254 210 270 210 C286 210 298 194 296 166 C288 176 252 176 244 166 Z"
              fill="#59341D"
            />
            {/* Eyes */}
            <circle cx="260" cy="158" r="2.6" fill="#1A1A1A" />
            <circle cx="280" cy="158" r="2.6" fill="#1A1A1A" />
            {/* Bulbous nose */}
            <ellipse cx="270" cy="166" rx="7" ry="5.5" fill="#E27A53" />
            {/* Mouth holding wire */}
            <circle cx="270" cy="177" r="4" fill="#2A160B" />
          </g>

          {/* === POSE 2: STARTLED LEAP IN SPLAYED X-POSE === */}
          <g className="cm-leaping" opacity="0">
            {/* Splayed legs */}
            <path d="M254 248 L228 282 L220 276" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M286 248 L308 282 L318 278" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />

            {/* Flung out arms */}
            <path d="M238 202 C214 198 196 202 184 210" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
            <path d="M302 202 C326 198 344 202 356 210" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
            <circle cx="182" cy="211" r="9" fill="#F9C79B" />
            <circle cx="358" cy="211" r="9" fill="#F9C79B" />

            {/* Spotted orange tunic */}
            <path d="M236 196 L304 190 L306 256 C286 262 254 262 234 256 Z" fill="#F59B1A" />
            <circle cx="252" cy="212" r="5" fill="#D97706" />
            <circle cx="274" cy="206" r="4" fill="#D97706" />
            <circle cx="292" cy="222" r="5.5" fill="#D97706" />
            <circle cx="262" cy="236" r="6" fill="#D97706" />
            <circle cx="284" cy="245" r="4.5" fill="#D97706" />
            <circle cx="245" cy="246" r="4" fill="#D97706" />

            {/* Head */}
            <circle cx="242" cy="166" r="7" fill="#F9C79B" />
            <circle cx="298" cy="166" r="7" fill="#F9C79B" />
            <rect x="246" y="138" width="48" height="50" rx="22" fill="#F9C79B" />
            <path
              d="M244 156 C244 134 258 124 272 128 C282 122 296 134 296 156 C288 148 254 148 244 156 Z"
              fill="#59341D"
            />
            <path
              d="M244 166 C242 194 254 210 270 210 C286 210 298 194 296 166 C288 176 252 176 244 166 Z"
              fill="#59341D"
            />
            {/* Wide shocked eyes */}
            <circle cx="260" cy="157" r="4" fill="#FFFFFF" />
            <circle cx="260" cy="157" r="1.8" fill="#1A1A1A" />
            <circle cx="280" cy="157" r="4" fill="#FFFFFF" />
            <circle cx="280" cy="157" r="1.8" fill="#1A1A1A" />
            <ellipse cx="270" cy="166" rx="7" ry="5.5" fill="#E27A53" />
            <circle cx="270" cy="177" r="4.5" fill="#2A160B" />
          </g>

          {/* === POSE 3: ELECTROCUTED X-RAY SKELETON FLASH === */}
          <g className="cm-zapped" opacity="0">
            {/* Jagged bright yellow electric aura */}
            <polygon
              points="270,104 286,126 312,116 306,144 338,146 322,172 372,188 344,210 374,232 332,238 338,274 304,264 316,298 282,276 270,298 258,276 224,298 236,264 202,274 208,238 166,232 196,210 168,188 218,172 202,146 234,144 228,116 254,126"
              fill="#FDE047"
            />
            {/* Glowing orange translucent silhouette */}
            <path d="M254 248 L228 282" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
            <path d="M286 248 L308 282" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
            <path d="M238 202 L184 210" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
            <path d="M302 202 L356 210" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
            <rect x="236" y="192" width="68" height="68" rx="14" fill="#FB923C" />
            <rect x="245" y="136" width="50" height="54" rx="22" fill="#FB923C" />

            {/* Pale cream-yellow X-ray skeleton */}
            {/* Skull */}
            <circle cx="270" cy="158" r="17" fill="#FEF3C7" />
            <rect x="259" y="169" width="22" height="12" rx="4" fill="#FEF3C7" />
            {/* Hollow X-ray eyes */}
            <circle cx="263" cy="157" r="4" fill="#1A1A1A" />
            <circle cx="277" cy="157" r="4" fill="#1A1A1A" />
            {/* Clenched teeth */}
            <path d="M262 175 L278 175" stroke="#1A1A1A" strokeWidth="1.8" />
            <path d="M266 172 L266 178 M270 172 L270 178 M274 172 L274 178" stroke="#1A1A1A" strokeWidth="1.4" />
            {/* Spine & ribs */}
            <line x1="270" y1="184" x2="270" y2="246" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
            <path
              d="M254 198 Q270 194 286 198 M252 208 Q270 204 288 208 M254 218 Q270 214 286 218 M258 228 Q270 225 282 228"
              stroke="#FEF3C7"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
            {/* Pelvis */}
            <ellipse cx="270" cy="246" rx="16" ry="7" fill="#FEF3C7" />
            {/* Arm & leg bones */}
            <line x1="250" y1="201" x2="188" y2="210" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
            <line x1="290" y1="201" x2="352" y2="210" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
            <line x1="256" y1="248" x2="230" y2="280" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
            <line x1="284" y1="248" x2="306" y2="280" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
          </g>

          {/* Right cable looping up from right rock into caveman's mouth */}
          <path
            d="M388 290 C318 282 274 246 270 177"
            stroke="#1A1A1A"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className="cm-wire-right"
          />
        </g>
      </svg>
    </div>
  );
}
