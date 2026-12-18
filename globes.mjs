import {rings} from './catalog.mjs?v=catalog1';

const vertex = `
attribute vec3 aPosition;
uniform vec3 uRight, uUp, uFront;
uniform vec2 uCenter, uScale;
varying vec3 vPosition;
void main() {
  vPosition = aPosition;
  gl_Position = vec4(
    uCenter + vec2(dot(aPosition, uRight), dot(aPosition, uUp)) * uScale,
    -dot(aPosition, uFront) * 0.19, 1.0
  );
}
`;

const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uFront, uLight;
uniform int uBody, uRing, uExtended;
uniform float uSpin;
uniform vec3 uRingColor, uRingBand, uSurfaceX, uSurfaceY, uPole;
varying vec3 vPosition;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.27, 0.71));
  p *= 9.7;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fractal(vec3 p) {
  return 0.55 * noise(p) + 0.26 * noise(p*2.05) + 0.13 * noise(p*4.17) + 0.06 * noise(p*8.3);
}
float region(vec2 p, vec2 center, vec2 size) {
  float longitude = mod(p.x - center.x + 180.0, 360.0) - 180.0;
  return 1.0 - length(vec2(longitude, p.y - center.y) / size);
}
vec3 earth(vec3 n, float terrain) {
  vec2 geo = degrees(vec2(atan(n.y, n.x), asin(clamp(n.z,-1.0,1.0))));
  float land = region(geo, vec2(-108,49), vec2(48,29));
  land = max(land, region(geo, vec2(-68,-13), vec2(25,47)));
  land = max(land, region(geo, vec2(-51,73), vec2(19,15)));
  land = max(land, region(geo, vec2(20,7), vec2(29,43)));
  land = max(land, region(geo, vec2(66,51), vec2(76,28)));
  land = max(land, region(geo, vec2(104,29), vec2(37,25)));
  land = max(land, region(geo, vec2(135,-25), vec2(23,15)));
  land = max(land, region(geo, vec2(115,-3), vec2(20,9)));
  land += (terrain - 0.53) * 2.2;
  vec3 water = mix(vec3(.026,.12,.32),vec3(.058,.32,.58),smoothstep(-.43,.01,land));
  vec3 ground = mix(vec3(.10,.26,.11),vec3(.62,.44,.24),
                    smoothstep(.38,.70, terrain + .13 * (1.0 - abs(n.z))));
  vec3 color = mix(water, ground, smoothstep(-.012,.024,land));
  color = mix(color, vec3(.81,.91,.98), smoothstep(.91,.995,abs(n.z) + (terrain-.5)*.14));
  float clouds = fractal(n * vec3(15.0,15.0,22.0) + vec3(2,12,4));
  return mix(color,vec3(.94,.97,1),smoothstep(.53,.74,clouds)*.87);
}
vec3 surface(vec3 n) {
  float terrain = fractal(n*6.0);
  if (uBody == 0) {
    float granular = fractal(n*44.0);
    return mix(vec3(1,.20,.015),vec3(1,.88,.49), smoothstep(.20,.77,.40*terrain+.60*granular));
  }
  if (uBody == 10 || uBody == 11) {
    float granules = fractal(n*31.0);
    vec3 ember = uBody == 10 ? vec3(.75,.045,.012) : vec3(.55,.042,.023);
    vec3 hot = uBody == 10 ? vec3(1,.68,.27) : vec3(.96,.33,.12);
    return mix(ember,hot,smoothstep(.24,.79,.4*terrain+.6*granules));
  }
  if (uBody == 12) return mix(vec3(.32,.52,.91),vec3(.92,.97,1.0),.5+.48*terrain);
  if (uBody == 1) {
    float craters = smoothstep(.28,.54,fractal(n*13.0));
    return mix(vec3(.24,.22,.21),vec3(.72,.67,.59), .65*craters+.35*terrain);
  }
  if (uBody == 2) {
    float wisps = fractal(n*vec3(8,8,28)+vec3(terrain*2.0));
    return mix(vec3(.68,.36,.13),vec3(1,.89,.59),.24+.64*wisps);
  }
  if (uBody == 3) return earth(n, terrain);
  if (uBody == 4) {
    vec3 stone = mix(vec3(.34,.10,.055),vec3(.84,.39,.19), smoothstep(.24,.76,terrain));
    return mix(stone,vec3(.90,.81,.73),smoothstep(.94,1.0,abs(n.z)+(terrain-.5)*.1));
  }
  float flow = fractal(n * vec3(4,4,12));
  float bands = .5 + .5 * sin(n.z * 34.0 + flow * 4.0);
  if (uBody == 5) {
    vec3 clouds = mix(vec3(.57,.31,.21),vec3(.91,.80,.65),smoothstep(.13,.91,bands*.71+terrain*.29));
    vec2 storm = vec2((atan(n.y,n.x)+.66)/.29,(n.z+.34)/.11);
    float eye = 1.0-smoothstep(.73,1.14,length(storm)+.18*sin(length(storm)*25.0));
    return mix(clouds,vec3(.73,.34,.22),eye*.85);
  }
  if (uBody == 6) return mix(vec3(.64,.44,.28),vec3(.96,.84,.63),.29+.54*bands);
  if (uBody == 7) return mix(vec3(.29,.64,.69),vec3(.57,.84,.83),.40+.31*bands+.16*flow);
  return mix(vec3(.15,.30,.65),vec3(.36,.64,.86),.38+.36*bands+.16*flow);
}
void main() {
  if (uRing == 1) {
    float r = length(vPosition);
    float width = uRingBand.y-uRingBand.x;
    float edge = smoothstep(uRingBand.x,uRingBand.x+width*.12,r)
      *(1.0-smoothstep(uRingBand.y-width*.12,uRingBand.y,r));
    float angular = atan(vPosition.y,vPosition.x);
    float radial = .83+.07*sin(r*132.0)+.06*sin(r*357.0)+.04*sin(r*720.0);
    float grains = mix(.94,1.0,noise(vec3(r*320.0,angular*110.0,1.0)));
    float granular = radial*grains;
    float shadow = step(dot(vPosition,uLight),0.0)*(1.0-smoothstep(.93,1.02,length(cross(vPosition,uLight))));
    float sunlight = step(.5,length(uLight));
    gl_FragColor = vec4(uRingColor*granular*mix(.09,1.0-.92*shadow,sunlight),edge*uRingBand.z);
    if (gl_FragColor.a < .015) discard;
    return;
  }
  vec3 normal = normalize(vPosition);
  vec3 surfaceNormal = vec3(dot(normal,uSurfaceX),dot(normal,uSurfaceY),dot(normal,uPole));
  float sn = sin(uSpin), cs = cos(uSpin);
  vec3 local = vec3(cs*surfaceNormal.x - sn*surfaceNormal.y, sn*surfaceNormal.x + cs*surfaceNormal.y, surfaceNormal.z);
  float facing = max(dot(normal,uFront),0.0);
  vec3 color = surface(local);
  if (uExtended == 1) {
    float detail = fractal(local*72.0);
    float strength = (uBody == 0 || uBody >= 10) ? .18 : .09;
    color *= 1.0 + strength*(detail-.5);
  }
  if (uBody == 0 || uBody >= 10) {
    gl_FragColor = vec4(color * (.70+.30*facing),1.0);
    return;
  }
  float light = max(dot(normal,uLight),0.0);
  float intensity = .15 + .85 * pow(light,.68);
  float rim = pow(1.0-facing,4.0) * (.24+.48*light);
  vec3 atmosphere = uBody == 3 ? vec3(.16,.42,.79) : vec3(.26,.35,.43);
  if (uExtended == 1) {
    if (uBody == 1) rim = 0.0;
    else if (uBody == 4) atmosphere = vec3(.55,.25,.12);
    else if (uBody == 2) atmosphere = vec3(.64,.48,.22);
    rim *= 1.0 + .35*light;
  }
  gl_FragColor = vec4(color * intensity + rim * atmosphere,1.0);
}
`;

function mesh(rows, columns, point) {
  const vertices = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      vertices.push(...point(row / rows, column / columns * 2 * Math.PI));
      if (!row || !column) continue;
      const end = row * (columns + 1) + column;
      const top = end - columns - 1;
      indices.push(top - 1, end - 1, end, top - 1, end, top);
    }
  }
  return {vertices: new Float32Array(vertices), indices: new Uint16Array(indices)};
}

function spherePoint(fraction, longitude) {
  const latitude = (fraction - .5) * Math.PI;
  return [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
}

function realRingMeshes(gl, spec) {
  return spec.bands.map(([inner,outer,opacity])=>{
    // Narrow rings need a minimal visible width, centered on the catalogued radius.
    const midpoint = (inner+outer)/(2*spec.radius);
    const half = Math.max((outer-inner)/(2*spec.radius),.006);
    const bounds = [midpoint-half,midpoint+half,opacity];
    const shape = mesh(1,144,(fraction,angle)=>{
      const radius = bounds[0]+(bounds[1]-bounds[0])*fraction;
      return spec.basis.x.map((x,i)=>radius*(x*Math.cos(angle)+spec.basis.y[i]*Math.sin(angle)));
    });
    return {shape:bufferMesh(gl,shape),bounds};
  });
}

function programFor(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      throw new Error(message);
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function bufferMesh(gl, {vertices, indices}) {
  const points = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, points);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const triangles = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  return {points, triangles, count:indices.length};
}

export function createGlobes(canvas) {
  const gl = canvas.getContext('webgl', {alpha:true, antialias:true, premultipliedAlpha:true});
  if (!gl) return null;
  const program = programFor(gl);
  const uniforms = Object.fromEntries(
    ['Right','Up','Front','Center','Scale','Light','Body','Ring','Spin','RingColor','RingBand','SurfaceX','SurfaceY','Pole','Extended']
      .map(name => [name, gl.getUniformLocation(program, 'u' + name)])
  );
  const points = gl.getAttribLocation(program, 'aPosition');
  const sphere = bufferMesh(gl, mesh(32, 48, spherePoint));
  const detailedSphere = bufferMesh(gl, mesh(64, 96, spherePoint));
  const planetaryRings = Object.fromEntries(Object.entries(rings).map(([id,spec])=>[id,realRingMeshes(gl,spec)]));
  gl.useProgram(program);
  gl.enableVertexAttribArray(points);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  function drawMesh(shape, isRing) {
    gl.uniform1i(uniforms.Ring, Number(isRing));
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.points);
    gl.vertexAttribPointer(points, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.triangles);
    gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
  }

  return {
    draw(marks, axes, width, height, spin) {
      const extended=document.getElementById('extended-graphics')?.checked===true;
      gl.uniform1i(uniforms.Extended,Number(extended));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3fv(uniforms.Right, axes.right);
      gl.uniform3fv(uniforms.Up, axes.up);
      gl.uniform3fv(uniforms.Front, axes.front);
      for (const {body,x,y,size,light,index,spinAngle} of marks) {
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform2f(uniforms.Center, 2 * x / width - 1, 1 - 2 * y / height);
        gl.uniform2f(uniforms.Scale, 2 * size / width, 2 * size / height);
        gl.uniform3fv(uniforms.Light, light);
        gl.uniform1i(uniforms.Body, index);
        gl.uniform1f(uniforms.Spin,spinAngle ?? spin);
        const basis = rings[body.id]?.basis;
        gl.uniform3fv(uniforms.SurfaceX,basis?.x ?? [1,0,0]);
        gl.uniform3fv(uniforms.SurfaceY,basis?.y ?? [0,1,0]);
        gl.uniform3fv(uniforms.Pole,basis?.normal ?? [0,0,1]);
        drawMesh(extended && size>24 ? detailedSphere : sphere, false);
        const ringLayers = planetaryRings[body.id];
        if (ringLayers) {
          gl.uniform3fv(uniforms.RingColor,rings[body.id].tone);
          for (const {shape,bounds} of ringLayers) {
            gl.uniform3fv(uniforms.RingBand,bounds);
            drawMesh(shape,true);
          }
        }
      }
    }
  };
}
