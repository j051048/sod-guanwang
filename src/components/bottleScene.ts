import {
  Group, LatheGeometry, Mesh, PerspectiveCamera, Scene, ShaderMaterial,
  TextureLoader, Vector2, WebGLRenderer, type Texture
} from 'three';

// All surfaces share a stock turntable silhouette. Coordinates are in units of bottle radius.
// The highlights represent fixed softboxes in camera space, so label and cap rotate independently of the rig.
const vertexShader = `
  varying vec3 eye, normalEye;
  varying vec2 surface;
  varying float y;
  void main() {
    vec4 p = modelViewMatrix * vec4(position,1.);
    normalEye = normalMatrix * normal;
    y = position.y;
    surface = uv;
    eye = -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`;

const studio = `
  varying vec3 eye, normalEye;
  varying vec2 surface;
  varying float y;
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
    gl_FragColor=vec4(c+.005*grain(),1.);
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
    gl_FragColor=vec4(color,1.);
  }
`;

const paper = studio + `
  uniform sampler2D foil;
  void main() {
    vec3 n=normalize(normalEye);
    float x=n.x;
    vec3 artwork=texture2D(foil,surface).rgb;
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
      gl_FragColor=vec4(mix(c,ink,coverage),1.);
    }else{
      gl_FragColor=vec4(mix(c,gild,min(1.,title*1.24)),1.);
    }
  }
`;

type Profile = [radius:number, height:number][];

function turn(profile:Profile,segments = 96){
  return new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),segments,-Math.PI);
}

function crown(){
  const teeth=56, slices=8;
  const profile:Profile=[
    [0,5.36],[.691,5.36],[.717,5.365],[.733,5.38],[.736,5.395],
    [.736,5.407],[.736,5.435],[.736,6.057],[.736,6.078],[.733,6.14],
    [.725,6.156],[.714,6.168],[.695,6.178],[.659,6.182],[0,6.182]
  ];
  const cap=turn(profile,teeth*slices);
  const vertices=cap.getAttribute('position');
  for(let i=0;i<=teeth*slices;i++){
    const groove=[0,0,.24,1,1,1,.24,0][i%slices];
    for(const j of [5,6,7,8]){
      const p=i*profile.length+j;
      const f=1-groove*((j===6||j===7)?.023:.011);
      vertices.setXYZ(p,vertices.getX(p)*f,vertices.getY(p),vertices.getZ(p)*f);
    }
  }
  cap.computeVertexNormals();
  return cap;
}

function model(foil:Texture){
  const group=new Group();
  group.position.y=-3.09;
  function part(shape:LatheGeometry,fragmentShader:string) {
    const material=new ShaderMaterial({
      vertexShader,fragmentShader,uniforms:fragmentShader===paper?{foil:{value:foil}}:{}
    });
    group.add(new Mesh(shape,material));
  }
  part(turn([
    [0,.014],[.77,.014],[.857,.016],[.91,.026],[.951,.049],[.979,.085],[.995,.147],[1,.22],
    [1,4.067],[.994,4.155],[.978,4.236],[.945,4.324],[.892,4.416],[.83,4.495],
    [.752,4.56],[.687,4.609],[.65,4.64],[.631,4.667],[.624,4.704],[.624,4.921],
    [.633,4.952],[.718,4.965],[.756,4.981],[.771,5.003],[.769,5.033],[.749,5.053],
    [.695,5.069],[.654,5.071],[.64,5.093],[.64,5.401],[0,5.401]
  ],132),glass);
  part(turn([[1.006,.506],[1.006,3.91]],132),paper);
  part(turn([[0,5.073],[.684,5.073],[.713,5.079],[.73,5.091],
    [.735,5.12],[.735,5.319],[.727,5.337],[.702,5.34],[0,5.34]]),cap);
  part(crown(),cap);
  return group;
}

// No permanent animation frame, shadow map or environment map is needed.
export async function bottleScene(canvas:HTMLCanvasElement,context:WebGL2RenderingContext){
  const texture=await new TextureLoader().loadAsync('/study/foil.webp?v=sgm');
  const renderer=new WebGLRenderer({canvas,context,antialias:true,alpha:true});
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const scene=new Scene();
  const camera=new PerspectiveCamera(9,1,1,90);
  const bottle=model(texture);
  scene.add(bottle);
  camera.position.set(0,3.4,40);
  camera.lookAt(0,0,0);
  function size() {
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!h || !w) return;
    const dpr=Math.min(2.5,Math.max(1.5,window.devicePixelRatio),1550/Math.max(1,h));
    const height=6.57;
    camera.aspect=w/h;
    camera.fov=2*Math.atan(height/(camera.position.length()*2))*180/Math.PI;
    camera.updateProjectionMatrix();
    renderer.setSize(Math.max(1,w*dpr), Math.max(1,h*dpr),false);
  }
  size();
  return {
    size,
    paint(angle:number){
      bottle.rotation.y=angle;
      renderer.render(scene,camera);
    },
    dispose(){
      bottle.children.forEach(child=>{
        const mesh=child as Mesh<LatheGeometry,ShaderMaterial>;
        mesh.geometry.dispose();mesh.material.dispose();
      });
      texture.dispose();
      renderer.dispose();
    }
  };
}
