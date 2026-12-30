export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {
    colors: {
      primary:'#173B2F', deep:'#0F2A21', secondary:'#2E6B52', accent:'#3F7A4E',
      lime:'#D6F35B', gold:'#C9A86A', ink:'#142019', muted:'#55645A', line:'#DDE4DF',
      night:'#0E1B15', nightcard:'#16241C', nightelev:'#1E3026'
    },
    fontFamily: {
      sans:['DM Sans','Hind Siliguri','system-ui','sans-serif'],
      display:['DM Sans','Hind Siliguri','system-ui','sans-serif']
    },
    fontSize: { xs:['13px','18px'], sm:['14px','20px'], base:['16px','24px'] },
    boxShadow: {
      premium:'0 24px 60px -24px rgba(23,59,47,.28)',
      lift:'0 32px 70px -28px rgba(23,59,47,.38)',
      glow:'0 0 0 1px rgba(63,122,78,.25), 0 18px 50px -18px rgba(63,122,78,.45)'
    },
    animation: {
      marquee:'marquee 32s linear infinite', float:'float 6s ease-in-out infinite',
      floatSlow:'float 9s ease-in-out infinite', pulseDot:'pulseDot 2s ease-in-out infinite'
    },
    keyframes: {
      marquee:{ from:{transform:'translateX(0)'}, to:{transform:'translateX(-50%)'} },
      float:{ '0%,100%':{transform:'translateY(0)'}, '50%':{transform:'translateY(-12px)'} },
      pulseDot:{ '0%,100%':{opacity:'1', transform:'scale(1)'}, '50%':{opacity:'.55', transform:'scale(.82)'} }
    }
  }},
  plugins: []
}
