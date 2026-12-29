// All surfaces share a stock turntable silhouette. Coordinates are in units of bottle radius.
// The highlights represent fixed softboxes in camera space, so label and cap rotate independently of the rig.
const vertexShader = `#version 300 es
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec2 uv;
  uniform vec2 spin;
  uniform vec2 focal;
  out vec3 eye, normalEye;
  out vec2 surface;
  out float y;
  const vec2 camera=vec2(3.4,40.);
  const float distanceToTarget=length(camera);
  vec3 viewAxis(vec3 p){
    float x=dot(spin,p.xz);
    float z=spin.x*p.z-spin.y*p.x;
    vec2 tilt=camera/distanceToTarget;
    return vec3(x,tilt.y*p.y-tilt.x*z,tilt.x*p.y+tilt.y*z);
  }
  void main() {
    vec3 p=viewAxis(position-vec3(0.,3.09,0.));
    normalEye = viewAxis(normal);
    y = position.y;
    surface = uv;
    eye = vec3(-p.xy,distanceToTarget-p.z);
    // Tight depth range preserves separation between the label and the glass.
    gl_Position = vec4(p.xy*focal,-8.*p.z,eye.z);
  }
`;

const studio = `#version 300 es
  precision highp float;
  in vec3 eye, normalEye;
  in vec2 surface;
  in float y;
  out vec4 colorOut;
  float beam(float x, float center, float radius) {
    float d = (x-center)/radius;
    return exp(-d*d);
  }
  float panel(vec2 p, vec2 center, vec2 halfSize, float softness) {
    vec2 d = abs(p-center) - halfSize;
    return 1.-smoothstep(-softness,softness,max(d.x,d.y));
  }
  float grain() {
    vec3 p = fract(vec3(gl_FragCoord.xyx)*.1031);
    p += dot(p, p.yzx+33.33);
    return fract((p.x+p.y)*p.z)-.5;
  }
`;

const glass = studio + `
  void main() {
    vec3 n=normalize(normalEye), v=normalize(eye);
    vec3 r=reflect(-v,n);
    float front=clamp(dot(n,v),0.,1.);
    float edge=pow(1.-front,2.);
    vec2 q=vec2(atan(r.x,r.z),asin(clamp(r.y,-1.,1.)));
    float x=n.x;
    // Deep amber absorption through the glass wall and its thick heel.
    float neck = smoothstep(4.66,4.85,y);
    float base = 1.-smoothstep(.31,.56,y);
    float glow = (.34 + .53*beam(y,4.18,.54) + .22*beam(y,.28,.12)) *
                 (.65+.44*beam(x,.55,.52)-.35*edge);
    glow *= 1.-.89*neck;
    vec3 c = vec3(.068,.022,.014)+vec3(.33,.106,.021)*glow;
    c += vec3(.24,.095,.03) * (beam(y,4.,.142) + .23*beam(y,.34,.037)) * (.14 + beam(x,.43,.44));
    c += vec3(.39,.184,.04) * (.3+beam(x,.61,.38))*beam(y,4.57,.092);
    c += vec3(.54,.238,.035) * beam(abs(x),.90,.06) * (.42+.56*glow);
    c *= (.68+.32*smoothstep(.035,.18,y))*(1.-base*.47);
    c *= 1.-.47*beam(y,.12,.065);
    float key = panel(q,vec2(-.97,.07),vec2(.22,.77),.063);
    float fill = panel(q,vec2(1.17,.05),vec2(.174,.89),.042);
    float rim = panel(q,vec2(-2.19,.29),vec2(.071,.98),.03)
             + panel(q,vec2(2.29,.26),vec2(.065,1.14),.037);
    float strip=panel(q,vec2(-.54,.36),vec2(.014,.86),.028)
              + panel(q,vec2(1.53,.22),vec2(.022,1.),.025);
    float roof = panel(q,vec2(-.52,1.13),vec2(.64,.11),.075);
    float bounce = beam(q.x,-1.12,.44) + .6*beam(q.x,1.25,.51);
    float light = .44*key + .39*fill + .72*rim + .26*strip + .46*roof + .10*bounce;
    light *= 1.-.72*neck-.41*base;
    light *= .60+.45*smoothstep(.2,.94,q.y+.48);
    light += edge * (.14 + .84*beam(front,.13,.065));
    light += .29*panel(q,vec2(.45,1.16),vec2(.65,.05),.045);
    light *= 1.-.66*beam(y,5.02,.05);
    c = mix(c,vec3(1.,.976,.917),clamp(light,0.,1.));
    c += vec3(.33,.167,.036)*beam(front,.266,.091)*beam(y,4.42,.3);
    c += vec3(.14,.095,.052)*beam(y,.053,.013);
    colorOut=vec4(c+.005*grain(),1.);
  }
`;

const cap = studio + `
  void main() {
    vec3 n=normalize(normalEye);
    vec3 v=normalize(eye);
    float x=n.x;
    float diffuse=dot(n,normalize(vec3(-.58,.59,.66)));
    float key=pow(max(0.,dot(n,normalize(vec3(-.39,.09,.9)))),18.);
    float sun=pow(max(0.,dot(n,normalize(vec3(-.36,.52,.7)))),9.);
    float rim=pow(max(0.,dot(n,normalize(vec3(.89,.21,.34)))),10.);
    float face=.625 + .28*diffuse + .074*key + .067*sun + .22*rim;
    face+=.15*smoothstep(.58,.98,n.y);
    face-=.13*beam(y,5.343,.025)+.052*beam(y,5.37,.022);
    face+=.028*grain();
    vec3 color=vec3(face+.038,face+.021,face+.011);
    colorOut=vec4(color,1.);
  }
`;

const paper = studio + `
  uniform sampler2D foil;
  void main() {
    vec3 n=normalize(normalEye);
    float x=n.x;
    vec3 artwork=texture(foil,surface).rgb;
    float title=artwork.r;
    float front=clamp(dot(normalize(eye),n),0.,1.);
    float s=grain();
    float light=.49+.62*front+.12*x + .17*beam(x,.55,.21);
    vec3 c = mix(vec3(.15,.06,.20),vec3(.234,.089,.295),surface.y)*light;
    c += vec3(.104,.082,.128)*beam(x,.43,.235);
    c += vec3(.055,.046,.084)*beam(x,-.62,.2);
    c += vec3(.18,.11,.098)*beam(abs(x),.973,.042);
    c += .054*s;
    float shimmer = .36*beam(x,-.5,.21)+.34*beam(x,.28,.25)+.14*beam(x,.83,.12);
    float wave=.13*sin(5.*x+y*2.3);
    vec3 gild = vec3(.94,.736,.374)*(.9+.16*front+.45*wave+.14*x);
    gild += vec3(.38,.51,.67)*shimmer + .14*s;
    // The green print above the title is separate from the gold foil.
    if(surface.y>.69){
      float coverage=smoothstep(.03,.65,artwork.g);
      vec3 ink=artwork/max(.14,artwork.g)*.72*(.92+.09*front+.08*shimmer);
      colorOut=vec4(mix(c,ink,coverage),1.);
    }else{
      colorOut=vec4(mix(c,gild,min(1.,title*1.24)),1.);
    }
  }
`;

type Profile = [radius:number, height:number][];
const glassProfile:Profile = [
  [0,.014],[.77,.014],[.857,.016],[.91,.026],[.951,.049],[.979,.085],[.995,.147],[1,.22],
  [1,4.067],[.994,4.155],[.978,4.236],[.945,4.324],[.892,4.416],[.83,4.495],
  [.752,4.56],[.687,4.609],[.65,4.64],[.631,4.667],[.624,4.704],[.624,4.921],
  [.633,4.952],[.718,4.965],[.756,4.981],[.771,5.003],[.769,5.033],[.749,5.053],
  [.695,5.069],[.654,5.071],[.64,5.093],[.64,5.401],[0,5.401]
];
const lidProfile:Profile = [
  [0,5.36],[.691,5.36],[.717,5.365],[.733,5.38],[.736,5.395],
  [.736,5.407],[.736,5.435],[.736,6.057],[.736,6.078],[.733,6.14],
  [.725,6.156],[.714,6.168],[.695,6.178],[.659,6.182],[0,6.182]
];

// A single rotation axis and three fixed materials only need a small indexed
// surface of revolution. Upload interleaved position, normal and UV data once.
function lathe(profile:Profile, segments:number) {
  const rings=profile.length;
  const points=new Float32Array((segments+1)*rings*8);
  const indices=new Uint16Array(segments*(rings-1)*6);
  const grooves=[0,0,.24,1,1,1,.24,0];
  function radius(i:number,j:number){
    const r=profile[j][0];
    if(profile!==lidProfile || j<5 || j>8) return r;
    const depth=(j===6 || j===7) ? .023 : .011;
    return r*(1-grooves[(i+8)%8]*depth);
  }
  const step=2*Math.PI/segments, chord=2*Math.sin(step);
  let cursor=0;
  for(let i=0;i<=segments;i++){
    const a=i*step-Math.PI, sin=Math.sin(a), cos=Math.cos(a);
    for(let j=0;j<rings;j++){
      const before=Math.max(0,j-1), after=Math.min(j+1,rings-1);
      const r=radius(i,j), h=profile[j][1];
      const dy=profile[after][1]-profile[before][1];
      const dr=radius(i,after)-radius(i,before);
      // Tangential slope along the moulded cap ridges.
      const slope=profile===lidProfile && r ? (radius(i+1,j)-radius(i-1,j))/(r*chord) : 0;
      const length=Math.sqrt(dy*dy*(1+slope*slope)+dr*dr)||1;
      const k=i*rings+j, v=k*8;
      points[v]=r*sin;points[v+1]=h;points[v+2]=r*cos;
      points[v+3]=dy*(sin-slope*cos)/length;
      points[v+4]=-dr/length;
      points[v+5]=dy*(cos+slope*sin)/length;
      points[v+6]=i/segments;points[v+7]=j/(rings-1);
      if(j===rings-1 || i===segments) continue;
      indices[cursor++]=k;indices[cursor++]=k+rings;indices[cursor++]=k+1;
      indices[cursor++]=k+1;indices[cursor++]=k+rings;indices[cursor++]=k+rings+1;
    }
  }
  return {points,indices};
}

export async function bottleScene(canvas:HTMLCanvasElement,gl:WebGL2RenderingContext,image=new Image()){
  // The offline poster generator invokes this module without the page controller.
  if(!image.src) image.src='/study/foil.webp?v=sgm2';
  await image.decode();
  if(gl.isContextLost()) throw new Error('WebGL context unavailable');

  const cleanup:Array<()=>void>=[];
  const dispose=()=>{ for(const release of cleanup) release(); cleanup.length=0; };
  function shader(type:number,source:string){
    const shader=gl.createShader(type)!;
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    return shader;
  }
  const vertex=shader(gl.VERTEX_SHADER,vertexShader);
  function link(source:string){
    const fragment=shader(gl.FRAGMENT_SHADER,source);
    const program=gl.createProgram()!;
    cleanup.push(()=>gl.deleteProgram(program));
    gl.attachShader(program,vertex);
    gl.attachShader(program,fragment);
    gl.linkProgram(program);
    gl.deleteShader(fragment);
    return program;
  }
  function upload(program:WebGLProgram,profile:Profile,segments:number){
    const {points,indices}=lathe(profile,segments);
    const array=gl.createVertexArray();
    const vbo=gl.createBuffer(), ibo=gl.createBuffer();
    cleanup.push(()=>{gl.deleteVertexArray(array);gl.deleteBuffer(vbo);gl.deleteBuffer(ibo)});
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    for(let index=0;index<3;index++){
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,index===2?2:3,gl.FLOAT,false,32,index*12);
    }
    const spin=gl.getUniformLocation(program,'spin');
    return (c:number,s:number)=>{
      gl.useProgram(program);
      gl.uniform2f(spin,c,s);
      gl.bindVertexArray(array);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    };
  }

  try {
    const label=link(paper), lid=link(cap), amber=link(glass);
    gl.deleteShader(vertex);
    const texture=gl.createTexture();
    cleanup.push(()=>gl.deleteTexture(texture));
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
    if(anisotropy){
      const max=gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,max));
    }
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    const programs=[label,lid,amber];
    for(const program of programs){
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)||'Shader unavailable');
    }
    // Opaque paper first so the depth test rejects the hidden glass pixels.
    const draws=[
      upload(label,[[1.006,.506],[1.006,3.91]],132),
      upload(lid,[[0,5.073],[.684,5.073],[.713,5.079],[.73,5.091],
        [.735,5.12],[.735,5.319],[.727,5.337],[.702,5.34],[0,5.34]],96),
      upload(lid,lidProfile,56*8),
      upload(amber,glassProfile,132)
    ];
    const focal=2*Math.hypot(3.4,40)/6.57;
    function size(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w || !h) return;
      const dpr=Math.min(2.5,Math.max(1.5,window.devicePixelRatio),1550/Math.max(w,h));
      const width=Math.round(w*dpr), height=Math.round(h*dpr);
      if(canvas.width!==width) canvas.width=width;
      if(canvas.height!==height) canvas.height=height;
      gl.viewport(0,0,width,height);
      for(const program of programs){
        gl.useProgram(program);
        gl.uniform2f(gl.getUniformLocation(program,'focal'),focal*h/w,focal);
      }
    }
    size();
    return {
      size,
      paint(angle:number){
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        const c=Math.cos(angle), s=Math.sin(angle);
        for(const draw of draws) draw(c,s);
      },
      dispose,
    };
  } catch(error) {
    dispose();
    throw error;
  }
}
