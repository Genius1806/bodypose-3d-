let capture;
let bodyPose;
let poses = [];
let connections = [];
let posture = "Detecting...";
let postureColor = [103, 232, 201];

let postureLabel;
let modelStatus;
let poseCount;
let alignmentScore;
let threeScene;
let threeCamera;
let threeRenderer;
let threeFigure;
let threeJoints = [];

function preload() {
    bodyPose = ml5.bodyPose("MoveNet", modelLoaded);
}

function setup() {
    const canvas = createCanvas(800, 500);
    canvas.parent("camera-stage");

    postureLabel = document.getElementById("posture-label");
    modelStatus = document.getElementById("model-status");
    poseCount = document.getElementById("pose-count");
    alignmentScore = document.getElementById("alignment-score");

    capture = createCapture(VIDEO);
    capture.size(800, 500);
    capture.hide();

    bodyPose.detectStart(capture, receivedPoses);
    connections = bodyPose.getSkeleton();
    initThreeScene();
}

function receivedPoses(results) {
    poses = results;
}

function modelLoaded() {
    console.log("BodyPose model loaded");
    const status = document.getElementById("model-status");
    if (status) {
        status.textContent = "Model ready";
    }
}

function draw() {
    image(capture, 0, 0, width, height);

    if (poses.length > 0) {
        let pose = poses[0];
        drawSkeleton(pose);
        drawKeypoints(pose);
        detectPosture(pose);
        updateThreeFigure(pose);
    }

    drawPostureBadge();
    updateInterface();
    animateThreeScene();
}

function drawSkeleton(pose) {
    for (let j = 0; j < connections.length; j++) {
        let pointAIndex = connections[j][0];
        let pointBIndex = connections[j][1];
        let pointA = pose.keypoints[pointAIndex];
        let pointB = pose.keypoints[pointBIndex];

        if (pointA.confidence > 0.1 && pointB.confidence > 0.1) {
            stroke(103, 232, 201);
            strokeWeight(3);
            line(pointA.x, pointA.y, pointB.x, pointB.y);
        }
    }
}

function drawKeypoints(pose) {
    for (let i = 0; i < pose.keypoints.length; i++) {
        let keypoint = pose.keypoints[i];

        if (keypoint.confidence > 0.1) {
            fill(246, 200, 95);
            noStroke();
            circle(keypoint.x, keypoint.y, 10);
        }
    }
}

function detectPosture(pose) {
    let leftShoulder = pose.left_shoulder;
    let rightShoulder = pose.right_shoulder;
    let leftEar = pose.left_ear;
    let rightEar = pose.right_ear;

    if (!leftShoulder || !rightShoulder || !leftEar || !rightEar) {
        posture = "Move into frame";
        postureColor = [246, 200, 95];
        return;
    }

    if (
        leftShoulder.confidence < 0.2 ||
        rightShoulder.confidence < 0.2 ||
        leftEar.confidence < 0.2 ||
        rightEar.confidence < 0.2
    ) {
        posture = "Body not clear";
        postureColor = [246, 200, 95];
        return;
    }

    let shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    let earY = (leftEar.y + rightEar.y) / 2;
    let headDrop = earY - shoulderY;

    if (alignmentScore) {
        alignmentScore.textContent = Math.round(headDrop);
    }

    if (headDrop > -35) {
        posture = "Bad posture";
        postureColor = [255, 107, 107];
    } else {
        posture = "Good posture";
        postureColor = [103, 232, 201];
    }
}

function drawPostureBadge() {
    noStroke();
    fill(5, 10, 18, 180);
    rect(18, 18, 280, 58, 8);
    fill(postureColor[0], postureColor[1], postureColor[2]);
    textSize(26);
    textAlign(LEFT, CENTER);
    text(posture, 34, 47);
}

function updateInterface() {
    if (postureLabel) {
        postureLabel.textContent = posture;
        postureLabel.style.color = `rgb(${postureColor[0]}, ${postureColor[1]}, ${postureColor[2]})`;
    }

    if (poseCount) {
        poseCount.textContent = poses.length;
    }
}

function initThreeScene() {
    const bgCanvas = document.getElementById("three-bg");
    threeScene = new THREE.Scene();
    threeCamera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
    threeCamera.position.set(0, 1.2, 7);

    threeRenderer = new THREE.WebGLRenderer({ canvas: bgCanvas, alpha: true, antialias: true });
    threeRenderer.setSize(window.innerWidth, window.innerHeight);
    threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const ambient = new THREE.AmbientLight(0xffffff, 0.8);
    const key = new THREE.DirectionalLight(0x67e8c9, 1.4);
    key.position.set(4, 6, 4);
    threeScene.add(ambient, key);

    const grid = new THREE.GridHelper(18, 32, 0x67e8c9, 0x2b3c4d);
    grid.position.y = -2.2;
    threeScene.add(grid);

    const ringGeometry = new THREE.TorusGeometry(2.5, 0.018, 12, 90);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x67e8c9, transparent: true, opacity: 0.35 });
    for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -1.8 + i * 0.45;
        threeScene.add(ring);
    }

    threeFigure = new THREE.Group();
    threeFigure.position.set(0, -0.3, -1.2);
    threeScene.add(threeFigure);

    const jointMaterial = new THREE.MeshStandardMaterial({ color: 0xf6c85f, roughness: 0.35 });
    for (let i = 0; i < 17; i++) {
        const joint = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 18), jointMaterial);
        joint.visible = false;
        threeJoints.push(joint);
        threeFigure.add(joint);
    }

    window.addEventListener("resize", resizeThreeScene);
}

function updateThreeFigure(pose) {
    if (!threeFigure || !pose.keypoints) {
        return;
    }

    for (let i = 0; i < threeJoints.length; i++) {
        const keypoint = pose.keypoints[i];
        const joint = threeJoints[i];

        if (!keypoint || keypoint.confidence < 0.15) {
            joint.visible = false;
            continue;
        }

        joint.visible = true;
        joint.position.x = map(keypoint.x, 0, width, -1.5, 1.5);
        joint.position.y = map(keypoint.y, 0, height, 1.2, -1.2);
        joint.position.z = Math.sin(frameCount * 0.02 + i) * 0.1;
    }
}

function animateThreeScene() {
    if (!threeRenderer) {
        return;
    }

    if (threeFigure) {
        threeFigure.rotation.y = Math.sin(frameCount * 0.01) * 0.18;
    }

    threeRenderer.render(threeScene, threeCamera);
}

function resizeThreeScene() {
    threeCamera.aspect = window.innerWidth / window.innerHeight;
    threeCamera.updateProjectionMatrix();
    threeRenderer.setSize(window.innerWidth, window.innerHeight);
}