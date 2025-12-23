uniform float time;
uniform float scale;
uniform float pointSize;
uniform vec2 mouse;

uniform vec2 resolution;
uniform float radius;
uniform float force;
uniform int mouseEffect;

#include <common>
#include <color_pars_vertex>

void main() {
  #include <color_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <project_vertex>

  gl_PointSize = pointSize;
  bool isPerspective = isPerspectiveMatrix(projectionMatrix);

  if (isPerspective) gl_PointSize *= scale / -mvPosition.z;

  float aspect = resolution.x / resolution.y;
  vec2 ndc = gl_Position.xy / gl_Position.w;
  vec2 ndcAdjusted = vec2(ndc.x * aspect, ndc.y);
  vec2 mouseAdjusted = vec2(mouse.x * aspect, mouse.y);
  float d = length(ndcAdjusted - mouseAdjusted);

  if (d > 1e-6 && d < radius) {
    if (mouseEffect == 0) {
      float magnify = 1.0 + force * (1.0 - d / radius);
      ndcAdjusted = mouseAdjusted + (ndcAdjusted - mouseAdjusted) * magnify;

      ndc = vec2(ndcAdjusted.x / aspect, ndcAdjusted.y);
      gl_Position.xy = ndc * gl_Position.w;
    } else if (mouseEffect == 1) {
      vec2 dir = normalize(ndcAdjusted - mouseAdjusted);
      ndcAdjusted += dir * (1.0 - d / radius) * force * 0.1;

      ndc = vec2(ndcAdjusted.x / aspect, ndcAdjusted.y);
      gl_Position.xy = ndc * gl_Position.w;
    }
  }
}
