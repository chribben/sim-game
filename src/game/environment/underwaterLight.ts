// Consistent scattering on the seabed and in the water behind it.
export const waterLight = /* glsl */ `
  uniform float t;
  uniform float night;
  uniform vec3 sunlight;
  vec3 oceanLight(vec3 ray) {
    float h = smoothstep(-.65,.55,ray.y);
    float angle = atan(ray.x, -ray.z) + ray.y*.38;
    float light = .5+.5*sin(angle*23.+sin(angle*13.)*2.+t*.4+sin(angle*9.-t*.32)*2.);
    float streak = pow(light,4.)*(.6+.4*sin(angle*148.+t*.71));
    vec3 color = mix(vec3(.001,.024,.085),vec3(.012,.43,.49),h*h);
    color += vec3(.035,.15,.15)*streak*h;
    vec3 refracted = normalize(vec3(sunlight.x*.77,.68,sunlight.z*.77));
    float glow=pow(max(0.,dot(ray,refracted)),10.);
    color+=vec3(.16,.42,.46)*glow*(.48+streak);
    return color*exp(min(cameraPosition.y,0.)*.057)*(1.-.91*night);
  }
  float caustic(vec2 p) {
    vec2 q = p*2.7;
    for(int i=1;i<=4;i++){
      q += sin(q.yx*1.23 + vec2(t*.54,-t*.47) + float(i));
    }
    return pow(1.-abs(sin(q.x+q.y)),5.);
  }`;

// Project the tracked spine along the refracted light. The penumbra grows
// with distance below the animal, softening both the body and long fins.
export const whaleShadow = /* glsl */ `
  uniform vec4 whale[8];
  uniform vec3 sunlight;
  float shadowAt(vec3 world){
    vec3 mid=whale[3].xyz;
    if(world.y>mid.y+2. || length(world-mid)>32.)return 0.;
    vec2 tilt=sunlight.xz*.58;
    vec2 p=world.xz-world.y*tilt;
    float shadow=0.;
    vec2 last=whale[0].xz-whale[0].y*tilt;
    for(int i=1;i<8;i++){
      vec4 b=whale[i];
      vec2 next=b.xz-b.y*tilt;
      vec2 seg=next-last;
      float u=clamp(dot(p-last,seg)/max(.001,dot(seg,seg)),0.,1.);
      float depth=mix(whale[i-1].y,b.y,u)-world.y;
      float width=mix(whale[i-1].w,b.w,u);
      float blur=.3+max(0.,depth)*.088;
      float r=length(p-last-seg*u);
      shadow=max(shadow,(1.-smoothstep(width*.64,width+blur,r))*smoothstep(0.,1.4,depth));
      last=next;
    }
    vec2 axis=normalize(whale[1].xz-whale[5].xz+vec2(.0001));
    vec2 rel=p-(mid.xz-mid.y*tilt);
    vec2 uv=vec2(dot(rel,axis),abs(dot(rel,vec2(-axis.y,axis.x))));
    float fin=length(vec2(uv.x+.48*uv.y-1.18,max(0.,uv.y-3.1)));
    shadow=max(shadow,.7*(1.-smoothstep(.2,1.05,fin))*smoothstep(.5,2.,mid.y-world.y));
    return shadow*(1.-smoothstep(8.,30.,mid.y-world.y));
  }`;
