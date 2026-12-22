import * as T from 'three'

// Preserve occlusion, compress the baked sun and replace its colour with spill
// from the projector or the fluorescents. No extra texture fetch or shadow pass.
export function relight(material:T.MeshBasicMaterial, state:T.Vector2, shell:boolean) {
  material.customProgramCacheKey=()=>shell?'room-shell':'room-furniture'
  material.onBeforeCompile=shader=>{
    shader.uniforms.lighting={value:state}
    shader.vertexShader='varying vec3 roomP;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      'roomP=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>')
    shader.fragmentShader='varying vec3 roomP; uniform vec2 lighting;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      float projector=lighting.x;
      float exam=lighting.y;
      vec3 irradiance=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.00001));
      float light=dot(irradiance,vec3(.25,.6,.15));
      vec3 dist=(roomP-vec3(0.,1.7,-6.6))*vec3(.30,.69,.42);
      float spill=1./(1.+dot(dist,dist));
      vec3 cold=diffuseColor.rgb*vec3(1.1,1.,.91)*(.28+.89*light/(.57+light));
      vec3 cinema=diffuseColor.rgb*(.24+.74*light/(.46+light))*(.62+1.68*spill);
      cinema+=vec3(.012,.024,.057)*smoothstep(.01,.61,light);
      outgoingLight=mix(outgoingLight,cold,exam);
      outgoingLight=mix(outgoingLight,cinema,projector);
      ${shell ? `
        if(roomP.y<.001) {
          vec2 tile=roomP.xz/.61+.5;
          vec2 edge=abs(fract(tile)-.5);
          vec2 aa=fwidth(tile)*.59+vec2(.0002);
          vec2 lines=smoothstep(vec2(.496)-aa,vec2(.496)+aa,edge);
          outgoingLight*=1.-.29*max(lines.x,lines.y);
          outgoingLight*=.982+.035*fract(dot(floor(tile),vec2(7.31,12.71)));
        }
      `:''}
      #include <opaque_fragment>
    `)
  }
}
