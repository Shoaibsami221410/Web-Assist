export function Caveman404Scene() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] select-none" aria-hidden="true">
      <style>{`
        /* 6-second full story loop:
           0% - 18%: Caveman crouched at plug, yanks cable apart (unplugs!)
           19% - 36%: Stands up, lifts unplugged cable to mouth and chews it
           37% - 46%: Startled leap upward in splayed X-pose
           47% - 66%: Mid-air electrocution X-ray skeleton flash
           67% - 82%: Drops back down, cable falls away
           83% - 100%: Settles and reconnects for seamless loop
        */

        @keyframes cmPoseUnplug {
          0%, 17%, 92%, 100% { opacity: 1; }
          18%, 91% { opacity: 0; }
        }
        @keyframes cmUnplugTug {
          0%, 4% { transform: translate(0px, 0px); }
          10% { transform: translate(8px, -3px); }
          15%, 18% { transform: translate(14px, -6px); }
          92%, 100% { transform: translate(0px, 0px); }
        }
        @keyframes cmPopSpark {
          0%, 11%, 19%, 100% { opacity: 0; transform: scale(0.5); }
          13%, 16% { opacity: 1; transform: scale(1.15); }
        }

        @keyframes cmPoseLiftChew {
          0%, 17%, 38%, 100% { opacity: 0; }
          18%, 37% { opacity: 1; }
        }
        @keyframes cmChewBob {
          18%, 22% { transform: translateY(0px); }
          25%, 29%, 33% { transform: translateY(-2px); }
          27%, 31%, 35% { transform: translateY(1px); }
        }
        @keyframes cmArmLift {
          0%, 17% { transform: rotate(38deg); }
          24%, 37% { transform: rotate(-18deg); }
          38%, 100% { transform: rotate(0deg); }
        }

        @keyframes cmPoseAir {
          0%, 37%, 78%, 100% { opacity: 0; }
          38%, 77% { opacity: 1; }
        }
        @keyframes cmJumpArc {
          0%, 37% { transform: translateY(0px); }
          43%, 67% { transform: translateY(-74px); }
          75% { transform: translateY(4px); }
          78%, 100% { transform: translateY(0px); }
        }
        @keyframes cmLeapNormal {
          0%, 37%, 78%, 100% { opacity: 0; }
          38%, 46%, 66%, 77% { opacity: 1; }
          47%, 65% { opacity: 0; }
        }
        @keyframes cmZapXray {
          0%, 46%, 66%, 100% { opacity: 0; }
          47%, 50%, 53%, 56%, 59%, 62%, 65% { opacity: 1; transform: translate(0px, 0px); }
          48.5%, 54.5%, 60.5% { opacity: 1; transform: translate(-3px, 1px); }
          51.5%, 57.5%, 63.5% { opacity: 1; transform: translate(3px, -1px); }
        }

        @keyframes cmPoseRecover {
          0%, 77%, 92%, 100% { opacity: 0; }
          78%, 91% { opacity: 1; }
        }

        @keyframes cmZapGlow {
          0%, 46%, 66%, 100% { opacity: 0; }
          47%, 51%, 55%, 59%, 63% { opacity: 1; }
          49%, 53%, 57%, 61% { opacity: 0.3; }
        }
        @keyframes cmWireConnected {
          0%, 11%, 93%, 100% { opacity: 1; }
          12%, 92% { opacity: 0; }
        }
        @keyframes cmWirePulled {
          0%, 11%, 19%, 100% { opacity: 0; }
          12%, 18% { opacity: 1; }
        }
        @keyframes cmWireMouth {
          0%, 18%, 78%, 100% { opacity: 0; }
          19%, 77% { opacity: 1; }
        }
        @keyframes cmWireDropped {
          0%, 77%, 93%, 100% { opacity: 0; }
          78%, 92% { opacity: 1; }
        }
        @keyframes cmWireFlash {
          0%, 46%, 66%, 100% { stroke: #1A1A1A; }
          47%, 51%, 55%, 59%, 63% { stroke: #FACC15; }
          49%, 53%, 57%, 61% { stroke: #1A1A1A; }
        }
        @keyframes cmLeftWireWhip {
          0%, 45%, 68%, 100% { transform: rotate(0deg); }
          50%, 62% { transform: rotate(-14deg); }
        }
        @keyframes cmShadowScale {
          0%, 37%, 78%, 100% { transform: scaleX(1); opacity: 0.9; }
          43%, 67% { transform: scaleX(0.55); opacity: 0.45; }
        }

        .cm-unplug-wrap {
          animation: cmPoseUnplug 6s steps(1, end) infinite;
        }
        .cm-unplug-tug {
          animation: cmUnplugTug 6s ease-in-out infinite;
        }
        .cm-pop-spark {
          animation: cmPopSpark 6s ease-out infinite;
          transform-box: view-box;
          transform-origin: 262px 286px;
        }
        .cm-lift-wrap {
          animation: cmPoseLiftChew 6s steps(1, end) infinite;
        }
        .cm-chew-bob {
          animation: cmChewBob 6s ease-in-out infinite;
        }
        .cm-arm-lift {
          animation: cmArmLift 6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          transform-box: view-box;
          transform-origin: 298px 206px;
        }
        .cm-air-wrap {
          animation: cmPoseAir 6s steps(1, end) infinite;
        }
        .cm-jump-arc {
          animation: cmJumpArc 6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .cm-leap-normal {
          animation: cmLeapNormal 6s steps(1, end) infinite;
        }
        .cm-zap-xray {
          animation: cmZapXray 6s linear infinite;
        }
        .cm-recover-wrap {
          animation: cmPoseRecover 6s steps(1, end) infinite;
        }
        .cm-glow {
          animation: cmZapGlow 6s linear infinite;
        }
        .cm-wire-connected {
          animation: cmWireConnected 6s steps(1, end) infinite;
        }
        .cm-wire-pulled {
          animation: cmWirePulled 6s steps(1, end) infinite;
        }
        .cm-wire-mouth {
          animation: cmWireMouth 6s steps(1, end) infinite;
        }
        .cm-wire-dropped {
          animation: cmWireDropped 6s steps(1, end) infinite;
        }
        .cm-wire-flash {
          animation: cmWireFlash 6s linear infinite;
        }
        .cm-wire-left {
          animation: cmLeftWireWhip 6s ease-in-out infinite;
          transform-box: view-box;
          transform-origin: 150px 292px;
        }
        .cm-shadow {
          animation: cmShadowScale 6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          transform-box: view-box;
          transform-origin: 270px 294px;
        }

        @media (prefers-reduced-motion: reduce) {
          .cm-unplug-wrap, .cm-unplug-tug, .cm-pop-spark, .cm-lift-wrap, .cm-chew-bob,
          .cm-arm-lift, .cm-air-wrap, .cm-jump-arc, .cm-leap-normal, .cm-zap-xray,
          .cm-recover-wrap, .cm-glow, .cm-wire-connected, .cm-wire-pulled, .cm-wire-mouth,
          .cm-wire-dropped, .cm-wire-flash, .cm-wire-left, .cm-shadow {
            animation: none !important;
          }
          .cm-unplug-wrap, .cm-wire-connected { opacity: 1 !important; }
          .cm-lift-wrap, .cm-air-wrap, .cm-recover-wrap, .cm-glow, .cm-pop-spark,
          .cm-wire-pulled, .cm-wire-mouth, .cm-wire-dropped { opacity: 0 !important; }
        }
      `}</style>

      <svg
        viewBox="0 0 540 315"
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Animated caveman unplugging a cable, putting it in his mouth, and getting zapped"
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
          <path d="M90 294 C90 245 104 202 124 202 C144 202 156 245 156 294 Z" fill="#E2E4E6" />
          <path
            d="M124 202 C140 202 154 245 156 294 L142 294 C140 250 132 212 124 202 Z"
            fill="#FDE047"
            className="cm-glow"
            opacity="0"
          />
          <rect x="76" y="168" width="94" height="36" rx="18" fill="#D8DADF" />
          <rect x="108" y="152" width="38" height="17" rx="8.5" fill="#E8EAEC" />
          <path d="M104 152 C100 132 102 114 115 114 C128 114 132 132 128 152 Z" fill="#D8DADF" />
          <ellipse cx="48" cy="291" rx="9" ry="6" fill="#D8DADF" />
          <ellipse cx="164" cy="292" rx="6" ry="4" fill="#C9CCD1" />
        </g>

        {/* Right green foliage */}
        <g>
          <path d="M366 294 C366 276 380 264 396 270 C406 258 424 264 428 294 Z" fill="#2FB62D" />
          <path d="M466 294 C466 280 480 274 490 281 C498 276 508 282 508 294 Z" fill="#39AC31" />
        </g>

        {/* Right tall monolith rock */}
        <g>
          <path d="M388 294 C388 188 400 94 438 94 C476 94 486 188 486 294 Z" fill="#E6E8EA" />
          <path
            d="M388 294 C388 192 400 100 432 95 C414 114 404 198 404 294 Z"
            fill="#D8DADF"
            opacity="0.6"
          />
          <path
            d="M388 294 C388 194 400 106 426 98 C406 122 398 202 398 294 Z"
            fill="#FDE047"
            className="cm-glow"
            opacity="0"
          />
          <ellipse cx="388" cy="291" rx="11" ry="7" fill="#D8DADF" />
          <ellipse cx="496" cy="292" rx="7" ry="4.5" fill="#D8DADF" />
        </g>

        {/* Left cable + socket along ground */}
        <g className="cm-wire-left">
          <path d="M150 292 L248 292" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" />
          <rect x="242" y="288" width="14" height="8" rx="2" fill="#1A1A1A" />
        </g>

        {/* Right cable State A: Connected to left socket on the ground */}
        <g className="cm-wire-connected">
          <path d="M256 292 L388 292" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" />
          <rect x="256" y="288" width="12" height="8" rx="2" fill="#2E3436" />
        </g>

        {/* Right cable State B: Just yanked / unplugged with pop sparks */}
        <g className="cm-wire-pulled" opacity="0">
          <path
            d="M388 292 C352 290 326 286 300 264"
            stroke="#1A1A1A"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="292" y="258" width="12" height="8" rx="2" transform="rotate(32 298 262)" fill="#1A1A1A" />
        </g>

        {/* Disconnect pop sparks at unplug moment */}
        <g className="cm-pop-spark" opacity="0">
          <line x1="262" y1="280" x2="262" y2="268" stroke="#F59B1A" strokeWidth="3" strokeLinecap="round" />
          <line x1="254" y1="283" x2="245" y2="275" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="270" y1="283" x2="279" y2="275" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
        </g>

        {/* Right cable State D: Dropped back on floor after zap */}
        <g className="cm-wire-dropped" opacity="0">
          <path
            d="M388 292 C346 292 316 286 282 292"
            stroke="#1A1A1A"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="274" y="288" width="12" height="8" rx="2" fill="#1A1A1A" />
        </g>

        {/* Caveman ground shadow */}
        <ellipse cx="270" cy="294" rx="44" ry="7" fill="#E4E6E8" className="cm-shadow" />

        {/* === BEAT 1: CAVEMAN CROUCHED UNPLUGGING THE CABLE === */}
        <g className="cm-unplug-wrap">
          <g className="cm-unplug-tug">
            {/* Bent legs */}
            <path d="M254 258 L248 290" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" />
            <path d="M286 258 L292 290" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" />
            <ellipse cx="246" cy="290" rx="11" ry="5.5" fill="#F9C79B" />
            <ellipse cx="294" cy="290" rx="11" ry="5.5" fill="#F9C79B" />

            {/* Leaning tunic */}
            <path d="M236 206 L304 202 L304 264 C284 270 254 270 234 264 Z" fill="#F59B1A" />
            <circle cx="252" cy="222" r="5" fill="#D97706" />
            <circle cx="274" cy="216" r="4" fill="#D97706" />
            <circle cx="290" cy="232" r="5.5" fill="#D97706" />
            <circle cx="262" cy="246" r="6" fill="#D97706" />
            <circle cx="284" cy="254" r="4.5" fill="#D97706" />

            {/* Left arm bracing, right arm reaching down to yank plug */}
            <path d="M238 216 C224 234 232 256 244 264" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
            <path d="M300 216 C308 238 300 258 286 274" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />

            {/* Head looking down at the cable */}
            <circle cx="242" cy="178" r="7" fill="#F9C79B" />
            <circle cx="298" cy="178" r="7" fill="#F9C79B" />
            <rect x="246" y="150" width="48" height="50" rx="22" fill="#F9C79B" />
            <path
              d="M244 168 C244 146 258 136 272 140 C282 134 296 146 296 168 C288 160 254 160 244 168 Z"
              fill="#59341D"
            />
            <path
              d="M244 178 C242 206 254 222 270 222 C286 222 298 206 296 178 C288 188 252 188 244 178 Z"
              fill="#59341D"
            />
            {/* Curious eyes looking downward */}
            <circle cx="260" cy="172" r="2.6" fill="#1A1A1A" />
            <circle cx="280" cy="172" r="2.6" fill="#1A1A1A" />
            <ellipse cx="270" cy="179" rx="7" ry="5.5" fill="#E27A53" />
          </g>
        </g>

        {/* === BEAT 2: STANDS UP, PUTS WIRE IN MOUTH & CHEWS === */}
        <g className="cm-lift-wrap" opacity="0">
          <g className="cm-chew-bob">
            {/* Legs */}
            <rect x="249" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
            <rect x="277" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
            <ellipse cx="253" cy="290" rx="11" ry="5.5" fill="#F9C79B" />
            <ellipse cx="287" cy="290" rx="11" ry="5.5" fill="#F9C79B" />

            {/* Left arm relaxed */}
            <path d="M236 205 C224 222 224 242 232 254" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />

            {/* Spotted orange tunic */}
            <path d="M236 196 L304 190 L306 258 C286 264 254 264 234 258 Z" fill="#F59B1A" />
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
            <circle cx="260" cy="158" r="2.6" fill="#1A1A1A" />
            <circle cx="280" cy="158" r="2.6" fill="#1A1A1A" />
            <ellipse cx="270" cy="166" rx="7" ry="5.5" fill="#E27A53" />
            <circle cx="270" cy="177" r="4.2" fill="#2A160B" />

            {/* Right arm raising the wire up to his mouth */}
            <g className="cm-arm-lift">
              <path
                d="M300 206 C312 196 300 182 280 180"
                stroke="#F9C79B"
                strokeWidth="14"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>

          {/* Cable held up into mouth */}
          <path
            d="M388 290 C318 282 276 246 270 177"
            stroke="#1A1A1A"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className="cm-wire-mouth"
          />
        </g>

        {/* === BEAT 3 & 4: STARTLED LEAP + MID-AIR ELECTROCUTION X-RAY === */}
        <g className="cm-air-wrap" opacity="0">
          <g className="cm-jump-arc">
            {/* Splayed leap pose */}
            <g className="cm-leap-normal">
              <path d="M254 248 L228 282 L220 276" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M286 248 L308 282 L318 278" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M238 202 C214 198 196 202 184 210" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
              <path d="M302 202 C326 198 344 202 356 210" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
              <circle cx="182" cy="211" r="9" fill="#F9C79B" />
              <circle cx="358" cy="211" r="9" fill="#F9C79B" />

              <path d="M236 196 L304 190 L306 256 C286 262 254 262 234 256 Z" fill="#F59B1A" />
              <circle cx="252" cy="212" r="5" fill="#D97706" />
              <circle cx="274" cy="206" r="4" fill="#D97706" />
              <circle cx="292" cy="222" r="5.5" fill="#D97706" />
              <circle cx="262" cy="236" r="6" fill="#D97706" />
              <circle cx="284" cy="245" r="4.5" fill="#D97706" />
              <circle cx="245" cy="246" r="4" fill="#D97706" />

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
              <circle cx="260" cy="157" r="4" fill="#FFFFFF" />
              <circle cx="260" cy="157" r="1.8" fill="#1A1A1A" />
              <circle cx="280" cy="157" r="4" fill="#FFFFFF" />
              <circle cx="280" cy="157" r="1.8" fill="#1A1A1A" />
              <ellipse cx="270" cy="166" rx="7" ry="5.5" fill="#E27A53" />
              <circle cx="270" cy="177" r="4.5" fill="#2A160B" />
            </g>

            {/* Electrocution X-Ray Skeleton pose */}
            <g className="cm-zap-xray" opacity="0">
              <polygon
                points="270,104 286,126 312,116 306,144 338,146 322,172 372,188 344,210 374,232 332,238 338,274 304,264 316,298 282,276 270,298 258,276 224,298 236,264 202,274 208,238 166,232 196,210 168,188 218,172 202,146 234,144 228,116 254,126"
                fill="#FDE047"
              />
              <path d="M254 248 L228 282" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
              <path d="M286 248 L308 282" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
              <path d="M238 202 L184 210" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
              <path d="M302 202 L356 210" stroke="#FB923C" strokeWidth="16" strokeLinecap="round" />
              <rect x="236" y="192" width="68" height="68" rx="14" fill="#FB923C" />
              <rect x="245" y="136" width="50" height="54" rx="22" fill="#FB923C" />

              <circle cx="270" cy="158" r="17" fill="#FEF3C7" />
              <rect x="259" y="169" width="22" height="12" rx="4" fill="#FEF3C7" />
              <circle cx="263" cy="157" r="4" fill="#1A1A1A" />
              <circle cx="277" cy="157" r="4" fill="#1A1A1A" />
              <path d="M262 175 L278 175" stroke="#1A1A1A" strokeWidth="1.8" />
              <path d="M266 172 L266 178 M270 172 L270 178 M274 172 L274 178" stroke="#1A1A1A" strokeWidth="1.4" />
              <line x1="270" y1="184" x2="270" y2="246" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
              <path
                d="M254 198 Q270 194 286 198 M252 208 Q270 204 288 208 M254 218 Q270 214 286 218 M258 228 Q270 225 282 228"
                stroke="#FEF3C7"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
              />
              <ellipse cx="270" cy="246" rx="16" ry="7" fill="#FEF3C7" />
              <line x1="250" y1="201" x2="188" y2="210" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
              <line x1="290" y1="201" x2="352" y2="210" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
              <line x1="256" y1="248" x2="230" y2="280" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
              <line x1="284" y1="248" x2="306" y2="280" stroke="#FEF3C7" strokeWidth="5" strokeLinecap="round" />
            </g>

            {/* Flashing live wire clamped in mouth while airborne */}
            <path
              d="M388 355 C318 320 274 246 270 177"
              stroke="#1A1A1A"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
              className="cm-wire-flash"
            />
          </g>
        </g>

        {/* === BEAT 5: DAZED LANDING BEFORE RECONNECTING === */}
        <g className="cm-recover-wrap" opacity="0">
          <rect x="249" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
          <rect x="277" y="250" width="14" height="42" rx="7" fill="#F9C79B" />
          <ellipse cx="253" cy="290" rx="11" ry="5.5" fill="#F9C79B" />
          <ellipse cx="287" cy="290" rx="11" ry="5.5" fill="#F9C79B" />

          <path d="M236 205 C224 222 224 242 232 254" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M304 205 C316 222 316 242 308 254" stroke="#F9C79B" strokeWidth="14" strokeLinecap="round" fill="none" />

          <path d="M236 196 L304 190 L306 258 C286 264 254 264 234 258 Z" fill="#F59B1A" />
          <circle cx="252" cy="212" r="5" fill="#D97706" />
          <circle cx="274" cy="206" r="4" fill="#D97706" />
          <circle cx="292" cy="222" r="5.5" fill="#D97706" />
          <circle cx="262" cy="236" r="6" fill="#D97706" />
          <circle cx="284" cy="245" r="4.5" fill="#D97706" />
          <circle cx="245" cy="246" r="4" fill="#D97706" />

          <circle cx="242" cy="166" r="7" fill="#F9C79B" />
          <circle cx="298" cy="166" r="7" fill="#F9C79B" />
          <rect x="246" y="138" width="48" height="50" rx="22" fill="#F9C79B" />
          {/* Spiky frizzed hair after shock */}
          <path
            d="M242 156 L248 134 L258 140 L268 122 L278 138 L290 128 L298 156 C288 148 254 148 242 156 Z"
            fill="#59341D"
          />
          <path
            d="M244 166 C242 194 254 210 270 210 C286 210 298 194 296 166 C288 176 252 176 244 166 Z"
            fill="#59341D"
          />
          {/* Dizzy spiral/wide eyes */}
          <circle cx="260" cy="158" r="3.4" fill="#FFFFFF" />
          <circle cx="261" cy="158" r="1.5" fill="#1A1A1A" />
          <circle cx="280" cy="158" r="3.4" fill="#FFFFFF" />
          <circle cx="279" cy="158" r="1.5" fill="#1A1A1A" />
          <ellipse cx="270" cy="166" rx="7" ry="5.5" fill="#E27A53" />
          {/* Little smoke puff */}
          <circle cx="278" cy="120" r="4" fill="#D8DADF" opacity="0.7" />
          <circle cx="286" cy="112" r="3" fill="#E6E8EA" opacity="0.5" />
        </g>
      </svg>
    </div>
  );
}
