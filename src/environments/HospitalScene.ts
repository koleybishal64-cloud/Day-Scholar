import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';

export interface HospitalCallbacks {
  onHeartbeatBeep: () => void;
}

export class HospitalScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly lights: THREE.Light[] = [];
  private readonly friends: NpcActor[] = [];
  private readonly hod: NpcActor;
  private readonly ecgCanvas: HTMLCanvasElement;
  private readonly ecgCtx: CanvasRenderingContext2D;
  private readonly ecgTex: THREE.CanvasTexture;
  private readonly idCardTex: THREE.CanvasTexture;
  private readonly hodLight: THREE.PointLight;
  private beepTimer = 0;
  private ecgPhase = 0;
  private focusMode: 'friends' | 'id_card' | 'hod' = 'friends';

  constructor(scene: THREE.Scene, collision: CollisionWorld, _callbacks: HospitalCallbacks) {
    this.scene = scene;
    collision.clear();

    this.scene.background = new THREE.Color(0xd9e6ec);
    this.scene.fog = new THREE.FogExp2(0xd9e6ec, 0.045);

    const hemi = new THREE.HemisphereLight(0xf6fbff, 0xa8b8c0, 1.35);
    this.scene.add(hemi);
    this.lights.push(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e8, 1.65);
    sun.position.set(5, 6, 4);
    this.scene.add(sun);
    this.lights.push(sun);

    // Sterile pale-white Indian hospital room walls & tiled floor
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6eef0, roughness: 0.85 });
    const dadoMat = new THREE.MeshStandardMaterial({ color: 0xb6ccd4, roughness: 0.78 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xd0d8da, roughness: 0.5 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.2, 8.5), floorMat);
    floor.position.set(0, -0.1, 0);
    this.group.add(floor);

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.2, 8.5), wallMat);
    ceil.position.set(0, 3.6, 0);
    this.group.add(ceil);

    // Side & back walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.7, 0.2), wallMat);
    backWall.position.set(0, 1.85, 4.1);
    this.group.add(backWall);

    [-4.1, 4.1].forEach((wx) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.7, 8.5), wallMat);
      w.position.set(wx, 1.85, 0);
      this.group.add(w);
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 8.5), dadoMat);
      d.position.set(wx, 0.58, 0);
      this.group.add(d);
    });

    // North wall with glass-windowed corridor door where the HOD stands smiling!
    const nLeft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.7, 0.2), wallMat);
    nLeft.position.set(-2.5, 1.85, -3.5);
    this.group.add(nLeft);
    const nRight = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.7, 0.2), wallMat);
    nRight.position.set(2.5, 1.85, -3.5);
    this.group.add(nRight);
    const nTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 0.2), wallMat);
    nTop.position.set(0, 3.1, -3.5);
    this.group.add(nTop);

    // Door frame + semi-translucent glass panel
    const doorLower = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.25, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xa4b8c2, roughness: 0.6 })
    );
    doorLower.position.set(0, 0.62, -3.5);
    this.group.add(doorLower);

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.25),
      new THREE.MeshBasicMaterial({ color: 0xc2d8e0, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    glass.position.set(0, 1.9, -3.5);
    this.group.add(glass);

    // Dimmer fluorescent corridor behind the glass door
    const corrBack = new THREE.Mesh(
      new THREE.BoxGeometry(8, 3.6, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x3b454c, roughness: 0.9 })
    );
    corrBack.position.set(0, 1.8, -6.2);
    this.group.add(corrBack);

    this.hodLight = new THREE.PointLight(0xd9f2ff, 0, 8, 1.5);
    this.hodLight.position.set(0, 2.5, -4.6);
    this.scene.add(this.hodLight);
    this.lights.push(this.hodLight);

    // Hospital Bed
    const bedFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.45, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x9aa9b2, metalness: 0.45, roughness: 0.4 })
    );
    bedFrame.position.set(0, 0.35, 1.6);
    this.group.add(bedFrame);

    const sheet = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.25, 2.38),
      new THREE.MeshStandardMaterial({ color: 0xf7fafb, roughness: 0.92 })
    );
    sheet.position.set(0, 0.68, 1.6);
    this.group.add(sheet);

    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.16, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })
    );
    pillow.position.set(0, 0.86, 2.45);
    this.group.add(pillow);

    // IV drip stand
    const ivPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xc2ccd2, metalness: 0.8 })
    );
    ivPole.position.set(-1.18, 1.1, 1.8);
    this.group.add(ivPole);

    // Working ECG Monitor canvas texture
    this.ecgCanvas = document.createElement('canvas');
    this.ecgCanvas.width = 256;
    this.ecgCanvas.height = 128;
    this.ecgCtx = this.ecgCanvas.getContext('2d')!;
    this.ecgTex = new THREE.CanvasTexture(this.ecgCanvas);

    const monitorStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.25, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xd0d6da, roughness: 0.5 })
    );
    monitorStand.position.set(1.42, 0.62, 1.9);
    this.group.add(monitorStand);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.34),
      new THREE.MeshBasicMaterial({ map: this.ecgTex })
    );
    screen.position.set(1.42, 1.48, 2.13);
    screen.rotation.y = Math.PI;
    this.group.add(screen);

    const monitorHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.42, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x262c32 })
    );
    monitorHead.position.set(1.42, 1.48, 2.0);
    this.group.add(monitorHead);

    // Kunal, Ishan & Shetal gathered warmly around Dev's bed
    const kunal = new NpcActor({
      name: 'Kunal',
      x: -1.45,
      z: 0.6,
      yaw: 0.65,
      topColor: 0x3b6e52,
      bottomColor: 0x252c36
    });
    const ishan = new NpcActor({
      name: 'Ishan',
      x: -0.95,
      z: -0.35,
      yaw: 0.35,
      topColor: 0x9b5435,
      bottomColor: 0x242a33
    });
    const shetal = new NpcActor({
      name: 'Shetal',
      x: 1.38,
      z: 0.45,
      yaw: -0.7,
      skinColor: 0xcf9b76,
      hairLong: true,
      topColor: 0x8f3f4f,
      bottomColor: 0x262936,
      accentColor: 0xe6cfa8
    });
    const doctor = new NpcActor({
      name: 'Doctor',
      x: 1.75,
      z: -0.65,
      yaw: -0.55,
      skinColor: 0xc89a78,
      hairColor: 0x32302e,
      topColor: 0xf4f8fa,
      bottomColor: 0x2c343c,
      accentColor: 0x52a8c2
    });
    this.friends.push(kunal, ishan, shetal, doctor);
    this.group.add(kunal.group, ishan.group, shetal.group, doctor.group);

    // Bedside table with Dev's College ID Card showing the erased Exam Hall name ("RAGHAV SEN — ROLL 047")!
    const nightStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.78, 0.56),
      new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.5 })
    );
    nightStand.position.set(-1.35, 0.39, 1.85);
    this.group.add(nightStand);

    const idCanvas = document.createElement('canvas');
    idCanvas.width = 256;
    idCanvas.height = 160;
    const idCtx = idCanvas.getContext('2d')!;
    idCtx.fillStyle = '#f6f2e8';
    idCtx.fillRect(0, 0, 256, 160);
    idCtx.fillStyle = '#203a5c';
    idCtx.fillRect(0, 0, 256, 36);
    idCtx.fillStyle = '#ffffff';
    idCtx.font = 'bold 14px sans-serif';
    idCtx.fillText('ENGINEERING COLLEGE ID', 28, 24);
    idCtx.fillStyle = '#2b303a';
    idCtx.fillRect(16, 48, 66, 82);
    idCtx.fillStyle = '#c89b74';
    idCtx.fillRect(32, 62, 34, 34);
    idCtx.fillStyle = '#1b2844';
    idCtx.fillRect(24, 98, 50, 32);
    idCtx.fillStyle = '#a81c28';
    idCtx.font = 'bold 18px monospace';
    idCtx.fillText('RAGHAV SEN', 96, 82);
    idCtx.fillStyle = '#1d2430';
    idCtx.font = 'bold 16px monospace';
    idCtx.fillText('ROLL NO: 047', 96, 110);
    idCtx.font = '12px sans-serif';
    idCtx.fillStyle = '#5c6672';
    idCtx.fillText('DAY SCHOLAR', 96, 134);
    this.idCardTex = new THREE.CanvasTexture(idCanvas);

    const idCardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.015, 0.18),
      new THREE.MeshStandardMaterial({ map: this.idCardTex, roughness: 0.35 })
    );
    idCardMesh.position.set(-1.32, 0.79, 1.82);
    idCardMesh.rotation.y = 0.35;
    this.group.add(idCardMesh);

    // THE HOD — standing motionless in the corridor behind the glass door with a cold smile!
    this.hod = new NpcActor({
      name: 'HOD',
      x: 0,
      z: -4.45,
      yaw: 0,
      skinColor: 0xc69f82,
      hairColor: 0x2a2725,
      topColor: 0x1b2029,
      bottomColor: 0x15181f,
      accentColor: 0xc99c4a,
      scale: 1.06
    });
    // Add unmistakable cold gold-rimmed spectacles & sharp smile right onto HOD's face!
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xf4ece4 })
    );
    smile.position.set(0, 1.56, 0.125);
    smile.rotation.z = Math.PI;
    this.hod.group.add(smile);
    this.hod.group.visible = false;
    this.group.add(this.hod.group);

    scene.add(this.group);
    this.drawEcg();
  }

  public setHodReveal(visible: boolean): void {
    this.focusMode = visible ? 'hod' : 'friends';
    this.hod.group.visible = visible;
    this.hodLight.intensity = visible ? 6.5 : 0;
  }

  public setCameraFocus(mode: 'friends' | 'id_card' | 'hod'): void {
    this.focusMode = mode;
    if (mode === 'hod') {
      this.hod.group.visible = true;
      this.hodLight.intensity = 6.8;
    }
  }

  public getCameraTransform(elapsed: number): { pos: THREE.Vector3; look: THREE.Vector3 } {
    if (this.focusMode === 'hod') {
      // Slow chilling zoom toward the glass door & the HOD's smiling face!
      const sway = Math.sin(elapsed * 0.7) * 0.04;
      return {
        pos: new THREE.Vector3(sway, 1.84, -0.35),
        look: new THREE.Vector3(0, 1.86, -4.45)
      };
    }
    if (this.focusMode === 'id_card') {
      return {
        pos: new THREE.Vector3(-0.82, 1.24, 2.08),
        look: new THREE.Vector3(-1.32, 0.79, 1.82)
      };
    }
    return {
      pos: new THREE.Vector3(Math.sin(elapsed * 0.35) * 0.18, 1.68, 2.3),
      look: new THREE.Vector3(0, 1.38, 0.1)
    };
  }

  public getInteractables(): Interactable[] {
    return [];
  }

  public update(dt: number, elapsed: number, _playerPos?: THREE.Vector3, onBeep?: () => void): void {
    this.friends.forEach((f) => f.update(dt, elapsed));
    if (this.hod.group.visible) {
      this.hod.update(dt, elapsed);
      this.hodLight.intensity = 6.0 + Math.sin(elapsed * 14) * 0.45;
    }

    // Live ECG waveform + steady beep
    this.ecgPhase += dt * 1.1;
    this.beepTimer += dt;
    const beatInterval = this.focusMode === 'hod' ? 0.64 : this.focusMode === 'id_card' ? 0.82 : 1.05;
    if (this.beepTimer >= beatInterval) {
      this.beepTimer = 0;
      onBeep?.();
    }
    this.drawEcg();
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.ecgTex.dispose();
    this.idCardTex.dispose();
  }

  private drawEcg(): void {
    const ctx = this.ecgCtx;
    const tense = this.focusMode === 'hod' || this.focusMode === 'id_card';
    ctx.fillStyle = '#071412';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = tense ? '#ff6464' : '#4ef29c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x < 256; x += 2) {
      const t = ((x / 256) + this.ecgPhase) % 1;
      let y = 68;
      if (t > 0.42 && t < 0.46) y = 52;
      else if (t >= 0.46 && t < 0.49) y = 18;
      else if (t >= 0.49 && t < 0.53) y = 104;
      else if (t >= 0.53 && t < 0.58) y = 58;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = tense ? '#ff8888' : '#7affb8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(this.focusMode === 'hod' ? 'BPM: 132' : this.focusMode === 'id_card' ? 'BPM: 108' : 'BPM: 76', 14, 24);
    this.ecgTex.needsUpdate = true;
  }
}
