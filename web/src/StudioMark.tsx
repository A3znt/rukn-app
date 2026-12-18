/** Decorative linework for the Rukn workspace. */
export default function StudioMark() {
 return <svg className="studio-mark" viewBox="0 0 310 230" aria-hidden="true" focusable="false">
  <defs>
   <linearGradient id="wood" x2="1" y2=".35"><stop stopColor="#f4ce91"/><stop offset=".34" stopColor="#bb854c"/><stop offset="1" stopColor="#835434"/></linearGradient>
   <linearGradient id="rim" x2=".8" y2="1"><stop stopColor="#ffe7b5"/><stop offset="1" stopColor="#c59460"/></linearGradient>
   <linearGradient id="niche" x2="0" y2="1"><stop stopColor="#e8b981" stopOpacity=".17"/><stop offset="1" stopColor="#422d22" stopOpacity=".05"/></linearGradient>
   <pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 0V5" stroke="#53361f" strokeOpacity=".55" strokeWidth="2"/></pattern>
  </defs>
  <g fill="none" stroke="#f6cf96" strokeWidth=".85">
    <path opacity=".46" fill="url(#niche)" d="M47 202V105a94 94 0 0 1 188 0v97"/>
    <path opacity=".24" d="M39 202V105a102 102 0 0 1 204 0v97M54 202V105a87 87 0 0 1 174 0v97M0 202h295"/>
    <path d="M252 49q2 11 11 12-9 1-11 12-1-11-11-12 10-1 11-12Z" fill="#ffdca0" stroke="none"/>
    <path d="M42 106h12m-6-6v12M213 27h8m-4-4v8"/>
  </g>
  <ellipse cx="147" cy="201" rx="124" ry="10" fill="#291b15" opacity=".45"/>
  <path fill="url(#wood)" d="M72 124h70v66c0 13-70 13-70 0Z"/>
  <path fill="url(#grain)" d="M72 124h70v66c0 13-70 13-70 0Z"/>
  <path fill="#9f693b" d="M32 116h150v8c0 24-150 24-150 0Z"/>
  <ellipse cx="107" cy="116" rx="75" ry="17" fill="url(#rim)" stroke="#ffdb95"/>
  <ellipse cx="112" cy="117" rx="25" ry="4" fill="#794f30" opacity=".25"/>
  <g className="olive">
   <path d="M107 84Q100 53 79 40M108 85Q122 58 151 49M109 87Q104 53 116 22" fill="none" stroke="#dfbd87" strokeWidth="1.6"/>
   <path fill="#bf995e" d="M111 41Q105 28 121 15Q122 32 111 41M107 60Q93 55 96 39Q107 47 107 60M109 54Q111 40 131 33Q125 48 109 54M95 56Q78 55 73 36Q92 42 95 56M121 65Q124 47 134 47Q134 58 121 65M134 57Q143 43 163 47Q152 58 134 57M128 60Q145 56 153 65Q138 68 128 60M102 70Q82 70 79 59Q93 58 102 70"/>
  </g>
  <path d="M99 75h17v9c0 6 13 7 13 19 0 6-2 10-8 14q-14 3-27 0c-7-4-8-9-8-14 0-12 13-14 13-19Z" fill="url(#rim)"/>
  <path d="M172 160h59v44c0 12-59 12-59 0Z" fill="url(#wood)"/>
  <path d="M172 160h59v44c0 12-59 12-59 0Z" fill="url(#grain)"/>
  <path d="M132 151h139v8c0 20-139 20-139 0Z" fill="#a46a39"/>
  <ellipse cx="201.5" cy="151" rx="69.5" ry="16" fill="url(#rim)" stroke="#ffe1a3"/>
  <path d="m178 149 31-6 22 5-31 7Z" fill="#6b4331"/>
  <path d="m178 145 31-6 22 5-31 7Z" fill="#ffefcf"/>
  <path d="m178 143 31-6 22 5-31 7Z" fill="#996b46"/>
 </svg>
}
