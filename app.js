// ===== Solar Panel AR Simulator — app.js =====

(function () {
  'use strict';

  // ===== DOM Elements =====
  const sliders = {
    panelTilt: document.getElementById('panel-tilt'),
    panelAzimuth: document.getElementById('panel-azimuth'),
    sunElevation: document.getElementById('sun-elevation'),
    sunAzimuth: document.getElementById('sun-azimuth'),
  };

  const displays = {
    panelTiltVal: document.getElementById('panel-tilt-val'),
    panelAzimuthVal: document.getElementById('panel-azimuth-val'),
    sunElevationVal: document.getElementById('sun-elevation-val'),
    sunAzimuthVal: document.getElementById('sun-azimuth-val'),
    infoAngle: document.getElementById('info-angle'),
    infoCosine: document.getElementById('info-cosine'),
    infoPower: document.getElementById('info-power'),
  };

  const powerMeterFill = document.getElementById('power-meter-fill');
  const toggleBtn = document.getElementById('toggle-controls');
  const controlsPanel = document.getElementById('controls');
  const btnOptimal = document.getElementById('btn-optimal');
  const btnAnimate = document.getElementById('btn-animate');
  const btnReset = document.getElementById('btn-reset');

  // ===== A-Frame Scene Elements =====
  const panelPivot = document.getElementById('panel-pivot');
  const sunGroup = document.getElementById('sun-group');
  const angleLabel = document.getElementById('angle-label');
  const powerLabel = document.getElementById('power-label');
  const angleArc = document.getElementById('angle-arc');
  const solarPanel = document.getElementById('solar-panel');

  // ===== State =====
  let animating = false;
  let animationId = null;
  let animationTime = 0;

  // Default values
  const DEFAULTS = {
    panelTilt: 30,
    panelAzimuth: 0,
    sunElevation: 45,
    sunAzimuth: 0,
  };

  // ===== Math Utilities =====
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  /**
   * Compute unit direction vector from elevation and azimuth angles.
   * Elevation: 0 = horizon, 90 = directly overhead.
   * Azimuth: 0 = +Z axis, increases clockwise when viewed from above.
   */
  function directionFromAngles(elevationDeg, azimuthDeg) {
    const elev = elevationDeg * DEG2RAD;
    const azim = azimuthDeg * DEG2RAD;
    const cosElev = Math.cos(elev);
    return new THREE.Vector3(
      cosElev * Math.sin(azim),
      Math.sin(elev),
      cosElev * Math.cos(azim)
    );
  }

  /**
   * Compute the panel normal vector given tilt and azimuth.
   * Tilt 0 = panel flat (normal points straight up).
   * Tilt 90 = panel vertical.
   * Azimuth rotates the tilt direction.
   */
  function panelNormalFromAngles(tiltDeg, azimuthDeg) {
    const tilt = tiltDeg * DEG2RAD;
    const azim = azimuthDeg * DEG2RAD;
    return new THREE.Vector3(
      Math.sin(tilt) * Math.sin(azim),
      Math.cos(tilt),
      Math.sin(tilt) * Math.cos(azim)
    );
  }

  /**
   * Compute angle between two unit vectors in degrees.
   */
  function angleBetween(v1, v2) {
    const dot = v1.dot(v2);
    // Clamp for numerical stability
    return Math.acos(Math.max(-1, Math.min(1, dot))) * RAD2DEG;
  }

  // ===== Scene Update =====
  function update() {
    const panelTilt = parseFloat(sliders.panelTilt.value);
    const panelAzimuth = parseFloat(sliders.panelAzimuth.value);
    const sunElevation = parseFloat(sliders.sunElevation.value);
    const sunAzimuth = parseFloat(sliders.sunAzimuth.value);

    // Update slider value displays
    displays.panelTiltVal.textContent = panelTilt + '\u00B0';
    displays.panelAzimuthVal.textContent = panelAzimuth + '\u00B0';
    displays.sunElevationVal.textContent = sunElevation + '\u00B0';
    displays.sunAzimuthVal.textContent = sunAzimuth + '\u00B0';

    // --- Panel Rotation ---
    // Tilt on X-axis, azimuth on Y-axis
    if (panelPivot) {
      panelPivot.setAttribute('rotation', {
        x: -panelTilt,
        y: panelAzimuth,
        z: 0,
      });
    }

    // --- Sun Arrow Position ---
    const sunDir = directionFromAngles(sunElevation, sunAzimuth);
    if (sunGroup) {
      // Position sun arrow origin at a distance from panel center
      const arrowLength = 1.0;
      const sunPos = sunDir.clone().multiplyScalar(arrowLength);
      sunGroup.setAttribute('position', {
        x: sunPos.x,
        y: 0.44 + sunPos.y,
        z: sunPos.z,
      });

      // Rotate arrow to point toward panel center
      // The arrow default orientation is along +Y; we need to rotate it to point along -sunDir
      const downDir = sunDir.clone().negate();
      const defaultUp = new THREE.Vector3(0, 1, 0);
      const quat = new THREE.Quaternion().setFromUnitVectors(defaultUp, downDir);
      const euler = new THREE.Euler().setFromQuaternion(quat, 'YXZ');

      const sunArrow = document.getElementById('sun-arrow');
      if (sunArrow) {
        sunArrow.setAttribute('rotation', {
          x: euler.x * RAD2DEG,
          y: euler.y * RAD2DEG,
          z: euler.z * RAD2DEG,
        });
      }
    }

    // --- Compute Angle & Power ---
    const panelNormal = panelNormalFromAngles(panelTilt, panelAzimuth);
    const theta = angleBetween(panelNormal, sunDir);
    const cosTheta = Math.cos(theta * DEG2RAD);
    const effectivePower = theta > 90 ? 0 : Math.max(0, cosTheta * 100);

    // --- Update Info Displays ---
    displays.infoAngle.textContent = theta.toFixed(1) + '\u00B0';
    displays.infoCosine.textContent = (theta > 90 ? 0 : cosTheta).toFixed(3);
    displays.infoPower.textContent = Math.round(effectivePower) + '%';

    // --- Update Power Meter ---
    powerMeterFill.style.width = effectivePower + '%';

    // Color gradient: green (high) -> yellow (mid) -> red (low)
    const powerColor = getPowerColor(effectivePower / 100);
    powerMeterFill.style.background = powerColor;
    displays.infoPower.style.color = powerColor;

    // --- Update 3D Labels ---
    if (angleLabel) {
      angleLabel.setAttribute('value', '\u03B8 = ' + theta.toFixed(1) + '\u00B0');
    }
    if (powerLabel) {
      const pwr = Math.round(effectivePower);
      powerLabel.setAttribute('value', 'Power = ' + pwr + '%');
      powerLabel.setAttribute('color', powerColor);
    }

    // --- Update Angle Arc ---
    updateAngleArc(panelNormal, sunDir, theta);

    // --- Panel Visual Feedback ---
    updatePanelAppearance(effectivePower);

    // --- Scene Directional Light follows sun ---
    const sceneLight = document.getElementById('scene-light');
    if (sceneLight) {
      sceneLight.setAttribute('position', {
        x: sunDir.x * 3,
        y: sunDir.y * 3 + 1,
        z: sunDir.z * 3,
      });
      const intensity = 0.3 + (effectivePower / 100) * 0.7;
      sceneLight.setAttribute('intensity', intensity);
    }
  }

  /**
   * Interpolate color from red -> yellow -> green based on value [0, 1].
   */
  function getPowerColor(t) {
    t = Math.max(0, Math.min(1, t));
    let r, g, b;
    if (t < 0.5) {
      // Red to Yellow
      const s = t / 0.5;
      r = 255;
      g = Math.round(200 * s);
      b = 0;
    } else {
      // Yellow to Green
      const s = (t - 0.5) / 0.5;
      r = Math.round(255 * (1 - s));
      g = Math.round(200 + 55 * s);
      b = Math.round(50 * s);
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /**
   * Update panel surface color based on effective power (dimming effect).
   */
  function updatePanelAppearance(power) {
    if (!solarPanel) return;
    const t = power / 100;
    // Interpolate between dark (#0d1f33) and active blue (#1a3a5c)
    const r = Math.round(13 + t * (26 - 13));
    const g = Math.round(31 + t * (58 - 31));
    const b = Math.round(51 + t * (92 - 51));
    solarPanel.setAttribute('color', 'rgb(' + r + ',' + g + ',' + b + ')');
  }

  /**
   * Draw a simple angle arc between panel normal and sun direction using small spheres.
   */
  function updateAngleArc(panelNormal, sunDir, theta) {
    if (!angleArc) return;

    // Remove existing arc children
    while (angleArc.firstChild) {
      angleArc.removeChild(angleArc.firstChild);
    }

    if (theta < 1 || theta > 179) return;

    const arcRadius = 0.2;
    const numDots = Math.min(Math.max(Math.round(theta / 5), 4), 25);

    // Create rotation from panelNormal to sunDir
    const nNorm = panelNormal.clone().normalize();
    const sNorm = sunDir.clone().normalize();

    for (let i = 0; i <= numDots; i++) {
      const frac = i / numDots;
      // Slerp between the two directions
      const vec = slerpVectors(nNorm, sNorm, frac);
      vec.multiplyScalar(arcRadius);

      const dot = document.createElement('a-sphere');
      dot.setAttribute('position', vec.x + ' ' + vec.y + ' ' + vec.z);
      dot.setAttribute('radius', '0.008');
      dot.setAttribute('color', '#ffffff');
      dot.setAttribute('material', 'emissive: #ffffff; emissiveIntensity: 0.4; opacity: 0.85');
      angleArc.appendChild(dot);
    }
  }

  /**
   * Spherical linear interpolation between two unit vectors.
   */
  function slerpVectors(v1, v2, t) {
    const dot = Math.max(-1, Math.min(1, v1.dot(v2)));
    const omega = Math.acos(dot);
    if (Math.abs(omega) < 0.001) {
      return v1.clone();
    }
    const sinOmega = Math.sin(omega);
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;
    return new THREE.Vector3(
      a * v1.x + b * v2.x,
      a * v1.y + b * v2.y,
      a * v1.z + b * v2.z
    ).normalize();
  }

  // ===== Event Listeners =====

  // Slider inputs
  Object.values(sliders).forEach(function (slider) {
    slider.addEventListener('input', function () {
      update();
    });
  });

  // Toggle controls visibility
  toggleBtn.addEventListener('click', function () {
    const isVisible = controlsPanel.classList.contains('controls-visible');
    if (isVisible) {
      controlsPanel.classList.remove('controls-visible');
      controlsPanel.classList.add('controls-hidden');
      toggleBtn.innerHTML = '&#9650;';
    } else {
      controlsPanel.classList.remove('controls-hidden');
      controlsPanel.classList.add('controls-visible');
      toggleBtn.innerHTML = '&#9660;';
    }
  });

  // Find Optimal Angle button
  btnOptimal.addEventListener('click', function () {
    // Set panel to face the sun directly
    const sunElev = parseFloat(sliders.sunElevation.value);
    const sunAzim = parseFloat(sliders.sunAzimuth.value);

    // Panel tilt should match sun elevation, azimuth should match
    sliders.panelTilt.value = sunElev;
    sliders.panelAzimuth.value = sunAzim;
    update();
  });

  // Animate Sun button
  btnAnimate.addEventListener('click', function () {
    if (animating) {
      stopAnimation();
    } else {
      startAnimation();
    }
  });

  // Reset button
  btnReset.addEventListener('click', function () {
    if (animating) stopAnimation();
    sliders.panelTilt.value = DEFAULTS.panelTilt;
    sliders.panelAzimuth.value = DEFAULTS.panelAzimuth;
    sliders.sunElevation.value = DEFAULTS.sunElevation;
    sliders.sunAzimuth.value = DEFAULTS.sunAzimuth;
    update();
  });

  // ===== Sun Animation =====
  function startAnimation() {
    animating = true;
    animationTime = 0;
    btnAnimate.textContent = 'Stop';
    btnAnimate.classList.add('active');

    function animate() {
      if (!animating) return;

      animationTime += 0.008;

      // Simulate sun arc: elevation goes from 0 -> 90 -> 0
      // Azimuth sweeps from 0 to 180
      const progress = (animationTime % 1);
      const elevation = Math.sin(progress * Math.PI) * 85;
      const azimuth = progress * 180;

      sliders.sunElevation.value = Math.round(elevation);
      sliders.sunAzimuth.value = Math.round(azimuth);
      update();

      animationId = requestAnimationFrame(animate);
    }

    animationId = requestAnimationFrame(animate);
  }

  function stopAnimation() {
    animating = false;
    btnAnimate.textContent = 'Animate Sun';
    btnAnimate.classList.remove('active');
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  // ===== Initial Update =====
  // Wait for A-Frame scene to initialize
  const scene = document.querySelector('a-scene');
  if (scene) {
    if (scene.hasLoaded) {
      update();
    } else {
      scene.addEventListener('loaded', function () {
        update();
      });
    }
  } else {
    update();
  }
})();
