// Sky dome with lit cirrus, the sun, and the environment light baked from it.
'use strict';
function makeSky(R, scene) {
  const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uT: U.time, uSun: { value: 1 } }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: 'varying vec3 vD;uniform float uT,uSun;' + GLSL_NOISE + GLSL_SKY + `
    void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);float m=max(dot(d,SUND),0.);
      if(d.y>.01){vec2 p=d.xz/(d.y+.16);vec2 w=vec2(fb(p*1.1+3.),fb(p*1.1+9.));float a=fb(vec2(p.x*.9+p.y*.5,p.y*2.6-p.x*1.0)*1.25+w*1.7+uT*.002);float b=fb(p*3.6+w*3.+uT*.004);
        float cl=smoothstep(.47,.83,a*.8+b*.3)*smoothstep(.015,.16,d.y);
        vec3 lit=mix(vec3(1.05,.50,.52),vec3(2.1,1.06,.50),pow(m,2.5)),sh=vec3(.50,.40,.58);c=mix(c,mix(sh,lit,.45+.75*b),cl*.72);
        float bank=smoothstep(.50,.72,fb(vec2(atan(d.x,d.z)*3.2,d.y*22.)+4.)+.05)*smoothstep(.02,.06,d.y)*smoothstep(.2,.09,d.y);c=mix(c,mix(vec3(.62,.38,.50),vec3(1.9,.86,.40),pow(m,2.)),bank*.6);}
      c+=uSun*(vec3(60.,38.,18.)*smoothstep(.99985,.99994,m)+vec3(5.,2.8,1.1)*pow(m,1400.));gl_FragColor=vec4(c,1.);}` });
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 32), mat); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  // Environment: the same sky above, warm-to-blue snow below
  const es = new T.Scene(), ed = dome.clone(); ed.material = mat.clone(); ed.material.uniforms.uSun = { value: 0 }; es.add(ed);
  const fl = new T.Mesh(new T.CircleGeometry(30, 32).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new T.MeshBasicMaterial({ color: new T.Color(.36, .38, .56) })); es.add(fl);
  const pm = new T.PMREMGenerator(R), rt = pm.fromScene(es, .02, .1, 100); scene.environment = rt.texture; pm.dispose();
  const sun = new T.DirectionalLight(new T.Color(1, .64, .35), 6.4); sun.castShadow = true; const sc = sun.shadow.camera; sc.near = 1; sc.far = 700; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .12; scene.add(sun, sun.target);
  const hemi = new T.HemisphereLight(new T.Color(.36, .50, 1), new T.Color(.5, .45, .62), .45); scene.add(hemi);
  scene.fog = new T.FogExp2(0xffffff, .000085);
  // Keep the shadow window ahead of the player and snapped to whole texels, so edges do not crawl
  const rt3 = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), SUN).normalize(), up3 = new T.Vector3().crossVectors(SUN, rt3).normalize(), c = new T.Vector3();
  return { sun, dome, hemi, aim(p, half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); const px = half * 2 / sun.shadow.mapSize.x, a = Math.round(p.dot(rt3) / px) * px, b = Math.round(p.dot(up3) / px) * px, d = p.dot(SUN); c.set(0, 0, 0).addScaledVector(rt3, a).addScaledVector(up3, b).addScaledVector(SUN, d); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, 380); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); } };
}
