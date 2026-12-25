export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: {
      primary:'#0E1E3A', deep:'#081426', secondary:'#2563EB', accent:'#14B8A6',
      gold:'#C9A86A', ink:'#101828', muted:'#5B6B82', line:'#E3EAF3',
      night:'#060D1A', nightcard:'#0D1930', nightelev:'#14233F'
    },
    fontFamily: {
      sans:['Inter','Hind Siliguri','system-ui','sans-serif'],
      display:['Sora','Hind Siliguri','Inter','system-ui','sans-serif']
    },
    boxShadow: {
      premium:'0 24px 60px -24px rgba(8,20,38,.28)',
      lift:'0 32px 70px -28px rgba(8,20,38,.38)',
      glow:'0 0 0 1px rgba(20,184,166,.25), 0 18px 50px -18px rgba(20,184,166,.55)'
    },
    animation: {
      marquee:'marquee 32s linear infinite',
      float:'float 6s ease-in-out infinite',
      floatSlow:'float 9s ease-in-out infinite',
      pulseDot:'pulseDot 2s ease-in-out infinite'
    },
    keyframes: {
      marquee:{ from:{transform:'translateX(0)'}, to:{transform:'translateX(-50%)'} },
      float:{ '0%,100%':{transform:'translateY(0)'}, '50%':{transform:'translateY(-12px)'} },
      pulseDot:{ '0%,100%':{opacity:'1', transform:'scale(1)'}, '50%':{opacity:'.55', transform:'scale(.82)'} }
    }
  }},
  plugins: []
}
