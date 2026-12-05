(() => {
  'use strict';
  // Heights in stage units, measured from the normal sprite sheets.
  const geometry = {
    koito: {idle:239, walk:246, guard:249, crouch:176, crouchGuard:173, jump:215},
    toru: {idle:267, walk:275, guard:271, crouch:190, crouchGuard:177, jump:223},
    madoka: {idle:255, walk:258, guard:268, crouch:185, crouchGuard:186, jump:225},
    hinana: {idle:255, walk:265, guard:271, crouch:188, crouchGuard:185, jump:227}
  };
  if (typeof module==='object' && module.exports) module.exports=geometry;
  else window.AquaFighterGeometry=geometry;
})();
