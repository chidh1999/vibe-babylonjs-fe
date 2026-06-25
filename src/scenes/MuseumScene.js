import { 
    Scene, 
    Vector3, 
    Color3, 
    UniversalCamera,
    HemisphericLight,
    DirectionalLight,
    StandardMaterial,
    MeshBuilder,
    PointerEventTypes,
    ActionManager,
    ExecuteCodeAction,
    SceneLoader,
    TransformNode
} from '@babylonjs/core';
import * as GUI from '@babylonjs/gui';
import '@babylonjs/loaders/glTF';

export class MuseumScene extends Scene {
    constructor(engine, apiService) {
        super(engine);
        this.engine = engine;
        this.apiService = apiService;
        this.models = [];
        this.camera = null;
        this.gui = null;
        this.canvas = engine.getRenderingCanvas();
        this.selectedModel = null;
        this.modelPlacementMode = false;
        this.editMode = false;
        this.selectedModelMesh = null;
        this.gizmoManager = null;
        this.transformMode = 'translate';
        this.isTransforming = false;
        this.snappingEnabled = false;
        this.snapIncrement = { translate: 0.5, rotate: 15, scale: 0.1 };
        this.currentEditPanel = null;
    }

    async createScene() {
        this.useGeometryIdsMap = false;
        this.useMaterialMeshMap = false;
        this.useMaterialTextureMap = false;
        
        this.setupCamera();
        this.setupLighting();
        this.ambientColor = new Color3(0.3, 0.3, 0.3);
        
        // Create museum ground only
        this.createMuseumGround();
        
        this.setupGUI();
        this.setupInteractions();
    }

    setupCamera() {
        this.camera = new UniversalCamera('camera', new Vector3(0, 5, -30), this);
        this.camera.setTarget(new Vector3(0, 3, 0));
        this.camera.attachControl(this.canvas, true);
        
        this.camera.speed = 2.0;
        this.camera.angularSensibility = 500;
        this.camera.inertia = 0.7;
        
        this.camera.applyGravity = false;
        this.camera.checkCollisions = false;
        
        this.camera.keysUp.push(87);
        this.camera.keysDown.push(83);
        this.camera.keysLeft.push(65);
        this.camera.keysRight.push(68);
        this.camera.keysUpward.push(69);
        this.camera.keysDownward.push(81);
        
        this.camera.accelerateNavigation = true;
        this.camera.ellipsoid = new Vector3(0, 0, 0);
        
        this.camera.minZ = 0.1;
        this.camera.maxZ = 500;
    }

    setupLighting() {
        const hemisphericLight = new HemisphericLight('hemisphericLight', new Vector3(0, 1, 0), this);
        hemisphericLight.intensity = 0.8;
        hemisphericLight.groundColor = new Color3(0.2, 0.2, 0.3);
        hemisphericLight.diffuse = new Color3(1, 1, 1);
        
        const directionalLight = new DirectionalLight('directionalLight', new Vector3(-1, -2, -1), this);
        directionalLight.intensity = 0.6;
        directionalLight.position = new Vector3(20, 40, 20);
        directionalLight.diffuse = new Color3(1, 0.95, 0.8);
    }

    createMuseumGround() {
        const ground = MeshBuilder.CreateGround('ground', { width: 500, height: 500 }, this);
        const groundMaterial = new StandardMaterial('groundMaterial', this);
        groundMaterial.diffuseColor = new Color3(0.9, 0.9, 0.95);
        groundMaterial.specularColor = new Color3(0.3, 0.3, 0.4);
        groundMaterial.roughness = 0.2;
        ground.material = groundMaterial;
        ground.checkCollisions = false;
    }

    setupGUI() {
        this.gui = GUI.AdvancedDynamicTexture.CreateFullscreenUI('UI');
        this.createControlPanel();
        this.createInfoPanel();
    }

    createInfoPanel() {
        const infoPanel = new GUI.Rectangle();
        infoPanel.widthInPixels = 90;
        infoPanel.heightInPixels = 50;
        infoPanel.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_RIGHT;
        infoPanel.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_TOP;
        infoPanel.topInPixels = 10;
        infoPanel.rightInPixels = 10;
        infoPanel.color = '#333';
        infoPanel.thickness = 1;
        infoPanel.background = '#1a1a1a';
        infoPanel.alpha = 0.95;
        infoPanel.cornerRadius = 2;

        const infoText = new GUI.TextBlock();
        infoText.text = 'WASD: Move\nE/Q: Up/Down\nMouse: Look';
        infoText.color = '#ffffff';
        infoText.fontSize = 7;
        infoText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        infoText.paddingLeft = 4;
        infoPanel.addControl(infoText);
        this.gui.addControl(infoPanel);
    }

    createButton(text, onClick) {
        const button = new GUI.Rectangle();
        button.widthInPixels = 66;
        button.heightInPixels = 14;
        button.color = '#555';
        button.thickness = 1;
        button.background = '#333333';
        button.alpha = 0.95;
        button.isPointerBlocker = true;
        button.cornerRadius = 2;
        button.paddingTop = 2;
        button.paddingBottom = 2;

        const buttonText = new GUI.TextBlock();
        buttonText.text = text;
        buttonText.color = '#ffffff';
        buttonText.fontSize = 8;
        buttonText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        buttonText.textVerticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_CENTER;
        button.addControl(buttonText);

        button.onPointerEnterObservable.add(() => {
            button.background = '#555555';
        });

        button.onPointerOutObservable.add(() => {
            button.background = '#333333';
        });

        button.onPointerDownObservable.add(() => {
            console.log('Button clicked:', text);
            onClick();
        });

        return button;
    }

    createControlPanel() {
        const controlPanel = new GUI.Rectangle();
        controlPanel.name = 'controlPanel';
        controlPanel.widthInPixels = 78;
        controlPanel.heightInPixels = 140;
        controlPanel.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_LEFT;
        controlPanel.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_TOP;
        controlPanel.topInPixels = 10;
        controlPanel.leftInPixels = 10;
        controlPanel.color = '#333';
        controlPanel.thickness = 1;
        controlPanel.background = '#1a1a1a';
        controlPanel.alpha = 0.97;
        controlPanel.isPointerBlocker = true;
        controlPanel.cornerRadius = 4;

        const mainStack = new GUI.StackPanel();
        mainStack.verticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_TOP;
        mainStack.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        mainStack.widthInPixels = 72;
        mainStack.topInPixels = 4;
        mainStack.spacing = 0;
        controlPanel.addControl(mainStack);

        const titleText = new GUI.TextBlock();
        titleText.text = 'Controls';
        titleText.color = '#ffffff';
        titleText.fontSize = 10;
        titleText.fontWeight = 'bold';
        titleText.heightInPixels = 18;
        titleText.marginBottom = 4;
        titleText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        mainStack.addControl(titleText);

        const btnStack = new GUI.StackPanel();
        btnStack.widthInPixels = 66;
        btnStack.heightInPixels = 50;
        btnStack.spacing = 4;
        btnStack.paddingTop = 2;
        mainStack.addControl(btnStack);

        const modelListBtn = this.createButton('Load 3D Models', () => this.showModelList());
        btnStack.addControl(modelListBtn);
        const modelPlacementBtn = this.createButton('Model Placement', () => this.toggleModelPlacementMode());
        btnStack.addControl(modelPlacementBtn);
        const editBtn = this.createButton('Edit Position', () => this.toggleEditMode());
        btnStack.addControl(editBtn);

        const instructions = new GUI.TextBlock();
        instructions.text = 'WASD: Move\nE/Q: Up/Down\nMouse: Look';
        instructions.color = '#cccccc';
        instructions.fontSize = 7;
        instructions.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        instructions.paddingTop = 8;
        instructions.heightInPixels = 35;
        mainStack.addControl(instructions);

        this.gui.addControl(controlPanel);
    }

    setupInteractions() {
        this.onPointerObservable.add((pointerInfo) => {
            if (pointerInfo.type === PointerEventTypes.POINTERPICK) {
                const pickedMesh = pointerInfo.pickInfo.pickedMesh;
                
                // Find the root model mesh (handle both root and child meshes)
                let modelMesh = null;
                if (pickedMesh) {
                    if (pickedMesh.metadata?.is3DModel) {
                        modelMesh = pickedMesh;
                    } else if (pickedMesh.metadata?.parentModel) {
                        modelMesh = pickedMesh.metadata.parentModel;
                    }
                }
                
                if (this.editMode && modelMesh) {
                    this.selectModelForEdit(modelMesh);
                } else if (this.modelPlacementMode) {
                    this.placeModelAtMousePosition(pointerInfo);
                } else if (modelMesh) {
                    this.showModelInfo(modelMesh);
                }
            } else if (pointerInfo.type === PointerEventTypes.POINTERMOVE) {
                if (this.editMode && this.isTransforming) {
                    this.updateTransformFromMouse(pointerInfo);
                }
            } else if (pointerInfo.type === PointerEventTypes.POINTERUP) {
                if (this.editMode && this.isTransforming) {
                    this.endTransform();
                }
            }
        });

        this.onKeyboardObservable.add((keyboardInfo) => {
            if (this.editMode && this.selectedModelMesh) {
                this.handleKeyboardModeSwitch(keyboardInfo);
            }
        });
    }

    async showModelList() {
        try {
            const response = await this.apiService.getModelsForExhibits();
            const models = response.models || response;
            this.showModelSelectionDialog(models);
        } catch (error) {
            console.error('Failed to load models:', error);
            this.showNotification('Failed to load models from server');
        }
    }

    showModelSelectionDialog(models) {
        this.gui.rootContainer.children.forEach(child => {
            if (child.name !== 'controlPanel') {
                this.gui.removeControl(child);
            }
        });

        const dialog = new GUI.Rectangle();
        dialog.widthInPixels = 280;
        dialog.heightInPixels = 350;
        dialog.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_CENTER;
        dialog.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_CENTER;
        dialog.color = '#333';
        dialog.thickness = 1;
        dialog.background = '#1a1a1a';
        dialog.alpha = 0.95;
        dialog.zIndex = 10;
        dialog.cornerRadius = 3;

        const title = new GUI.TextBlock();
        title.text = 'Select 3D Model';
        title.color = '#ffffff';
        title.fontSize = 12;
        title.fontWeight = 'bold';
        title.paddingBottom = 8;
        title.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        dialog.addControl(title);

        const scrollViewer = new GUI.ScrollViewer();
        scrollViewer.width = 0.95;
        scrollViewer.height = 0.7;
        scrollViewer.topInPixels = 30;
        scrollViewer.background = '#2a2a2a';
        scrollViewer.thickness = 1;
        scrollViewer.color = '#555';
        dialog.addControl(scrollViewer);

        const stackPanel = new GUI.StackPanel();
        stackPanel.width = 1;
        stackPanel.verticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_TOP;
        scrollViewer.addControl(stackPanel);

        if (models.length === 0) {
            const noModelsText = new GUI.TextBlock();
            noModelsText.text = 'No models available.\nUpload models in the backend first.';
            noModelsText.color = '#cccccc';
            noModelsText.fontSize = 10;
            noModelsText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
            noModelsText.paddingTop = 20;
            stackPanel.addControl(noModelsText);
        } else {
            models.forEach((model) => {
                const modelBtn = this.createButton(
                    `${model.name}`,
                    () => {
                        this.selectedModel = model;
                        this.gui.removeControl(dialog);
                        this.showNotification(`Selected: ${model.name}. Click "Model Placement" to place it.`);
                    }
                );
                modelBtn.widthInPixels = 240;
                modelBtn.heightInPixels = 22;
                modelBtn.paddingTop = 2;
                modelBtn.paddingBottom = 2;
                stackPanel.addControl(modelBtn);
            });
        }

        const closeBtn = this.createButton('Close', () => {
            this.gui.removeControl(dialog);
        });
        closeBtn.widthInPixels = 80;
        closeBtn.heightInPixels = 22;
        closeBtn.topInPixels = 315;
        closeBtn.leftInPixels = 100;
        dialog.addControl(closeBtn);

        this.gui.addControl(dialog);
    }

    toggleModelPlacementMode() {
        if (!this.selectedModel) {
            this.showNotification('Please select a 3D model first! Click "Load 3D Models" to select.');
            return;
        }

        this.modelPlacementMode = !this.modelPlacementMode;
        
        if (this.modelPlacementMode) {
            this.showNotification('Model Placement Mode ON - Click on ground to place the 3D model');
        } else {
            this.showNotification('Model Placement Mode OFF');
        }
    }

    async load3DModel(modelData, position) {
        try {
            console.log('aaaaaaa');
            const modelUrl = this.apiService.getModelDownloadUrl(modelData.id);
            console.log('Loading 3D model from:', modelUrl);
            console.log('Model data:', modelData);

            const result = await SceneLoader.ImportMeshAsync(
                "",
                modelUrl,
                "",
                this
            );
                
            const rootMesh = result.meshes[0];
            const modelIndex = this.models.length;

            rootMesh.name = `model_${modelIndex}`;
            rootMesh.position.set(position.x, position.y || 0, position.z);

            // Compute bounding box from all meshes to get accurate size
            let min = new Vector3(Number.MAX_VALUE, Number.MAX_VALUE, Number.MAX_VALUE);
            let max = new Vector3(-Number.MAX_VALUE, -Number.MAX_VALUE, -Number.MAX_VALUE);
            
            result.meshes.forEach(mesh => {
                if (mesh.getBoundingInfo) {
                    const boundingBox = mesh.getBoundingInfo().boundingBox;
                    min.x = Math.min(min.x, boundingBox.minimum.x);
                    min.y = Math.min(min.y, boundingBox.minimum.y);
                    min.z = Math.min(min.z, boundingBox.minimum.z);
                    max.x = Math.max(max.x, boundingBox.maximum.x);
                    max.y = Math.max(max.y, boundingBox.maximum.y);
                    max.z = Math.max(max.z, boundingBox.maximum.z);
                }
            });
            
            const sizeX = max.x - min.x;
            const sizeY = max.y - min.y;
            const sizeZ = max.z - min.z;
            const maxSize = Math.max(sizeX, sizeY, sizeZ);
            console.log('Model computed size:', {x: sizeX, y: sizeY, z: sizeZ}, 'Max size:', maxSize);
            
            // Always apply scaling, even for small models
            const targetSize = 0.6; // Reduced by 70% (from 2.0 to 0.6)
            if (maxSize > 0) {
                const scaleFactor = targetSize / maxSize;
                const clampedScale = Math.max(0.01, Math.min(5, scaleFactor));
                rootMesh.scaling.set(clampedScale, clampedScale, clampedScale);
                console.log('Applied scale:', clampedScale);
            } else {
                // Fallback: apply a small default scale
                rootMesh.scaling.set(0.01, 0.01, 0.01);
                console.log('Applied default scale: 0.01');
            }

            rootMesh.metadata = { 
                modelId: modelData.id, 
                modelData: modelData,
                is3DModel: true
            };

            result.meshes.forEach(mesh => {
                if (mesh.material) {
                    const simpleMat = new StandardMaterial(mesh.material.name + '_simple', this);
                    simpleMat.diffuseColor = new Color3(0.7, 0.7, 0.7);
                    simpleMat.specularColor = new Color3(0.3, 0.3, 0.3);
                    simpleMat.maxSimultaneousLights = 2;
                    mesh.material = simpleMat;
                }
                if (mesh.metadata) {
                    mesh.metadata.parentModel = rootMesh;
                } else {
                    mesh.metadata = { parentModel: rootMesh };
                }
                mesh.isPickable = true;
            });

            rootMesh.actionManager = new ActionManager(this);
            rootMesh.actionManager.registerAction(
                new ExecuteCodeAction(
                    ActionManager.OnPickTrigger,
                    () => this.showModelInfo(rootMesh)
                )
            );

            this.models.push({
                mesh: rootMesh,
                data: modelData,
                position: position
            });

            this.showNotification(`Loaded 3D model: ${modelData.name}`);
            console.log(`Model ${modelData.name} loaded successfully. Meshes: ${result.meshes.length}`);
            return rootMesh;

        } catch (error) {
            console.error('Failed to load 3D model:', error);
            this.showNotification(`Failed to load model: ${error.message}`);
            return null;
        }
    }

    showModelInfo(modelMesh) {
        const modelData = modelMesh.metadata?.modelData;
        if (!modelData) return;

        this.gui.rootContainer.children.forEach(child => {
            if (child.name === 'modelInfoPanel') {
                this.gui.removeControl(child);
            }
        });

        const infoPanel = new GUI.Rectangle();
        infoPanel.name = 'modelInfoPanel';
        infoPanel.widthInPixels = 200;
        infoPanel.heightInPixels = 80;
        infoPanel.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_LEFT;
        infoPanel.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_BOTTOM;
        infoPanel.leftInPixels = 10;
        infoPanel.bottomInPixels = 10;
        infoPanel.color = '#333';
        infoPanel.thickness = 1;
        infoPanel.background = '#1a1a1a';
        infoPanel.alpha = 0.95;
        infoPanel.cornerRadius = 2;

        const infoText = new GUI.TextBlock();
        infoText.text = `${modelData.name}\n`;
        infoText.text += `${(modelData.fileSize / 1024 / 1024).toFixed(2)} MB\n`;
        infoText.text += `Pos: (${modelMesh.position.x.toFixed(1)}, ${modelMesh.position.y.toFixed(1)}, ${modelMesh.position.z.toFixed(1)})`;
        infoText.color = '#ffffff';
        infoText.fontSize = 8;
        infoText.paddingTop = 6;
        infoText.paddingLeft = 6;
        infoText.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        infoPanel.addControl(infoText);

        const closeBtn = this.createButton('Close', () => {
            this.gui.removeControl(infoPanel);
        });
        closeBtn.widthInPixels = 50;
        closeBtn.heightInPixels = 18;
        closeBtn.horizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_RIGHT;
        closeBtn.verticalAlignment = GUI.Control.VERTICAL_ALIGNMENT_BOTTOM;
        closeBtn.bottomInPixels = 5;
        closeBtn.rightInPixels = 5;
        infoPanel.addControl(closeBtn);

        this.gui.addControl(infoPanel);
    }

    placeModelAtMousePosition(pointerInfo) {
        const pickResult = pointerInfo.pickInfo;
        
        if (!pickResult || !pickResult.pickedPoint) {
            this.showNotification('Click on the ground to place model!');
            return;
        }

        const position = pickResult.pickedPoint;
        
        const modelPosition = {
            x: Math.round(position.x * 2) / 2,
            y: 0,
            z: Math.round(position.z * 2) / 2
        };

        if (Math.abs(modelPosition.x) > 245 || Math.abs(modelPosition.z) > 245) {
            this.showNotification('Position is outside museum bounds!');
            return;
        }

        this.load3DModel(this.selectedModel, modelPosition);
        
        this.modelPlacementMode = false;
        this.selectedModel = null;
    }

    showNotification(message) {
        const notification = new GUI.Rectangle();
        notification.widthInPixels = 180;
        notification.heightInPixels = 30;
        notification.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_CENTER;
        notification.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_BOTTOM;
        notification.topInPixels = -50;
        notification.color = '#333';
        notification.thickness = 1;
        notification.background = '#1a1a1a';
        notification.alpha = 0.95;
        notification.cornerRadius = 2;

        const text = new GUI.TextBlock();
        text.text = message;
        text.color = '#ffffff';
        text.fontSize = 8;
        text.textWrapping = true;
        text.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_CENTER;
        notification.addControl(text);

        this.gui.addControl(notification);

        setTimeout(() => {
            this.gui.removeControl(notification);
        }, 3000);
    }

    toggleEditMode() {
        this.editMode = !this.editMode;
        if (this.editMode) {
            this.modelPlacementMode = false;
            this.camera.detachControl();
            this.showNotification('Edit Mode ON - Click 3D model to select, use mouse to transform');
        } else {
            this.camera.attachControl(this.canvas, true);
            this.deselectModel();
            this.showNotification('Edit Mode OFF');
        }
    }

    selectModelForEdit(modelMesh) {
        this.deselectModel();
        this.selectedModelMesh = modelMesh;
        
        this.selectedModelMesh.metadata._originalPickable = this.selectedModelMesh.isPickable;
        this.selectedModelMesh.isPickable = false;
        
        const material = modelMesh.material;
        if (material) {
            material.emissiveColor = new Color3(0.2, 0.2, 0.2);
        }
        modelMesh.metadata.originalEmissive = material ? material.emissiveColor.clone() : null;
        
        this.createTransformGizmo();
        this.showEditGUI();
        this.showNotification(`Selected: ${modelMesh.metadata.modelData.name}. Use mouse to transform, T/R/S for modes, ESC to finish.`);
    }

    createTransformGizmo() {
        if (this.gizmoManager) {
            this.gizmoManager.dispose();
        }

        this.gizmoManager = new TransformNode('gizmoManager', this);
        this.gizmoManager.position = this.selectedModelMesh.position.clone();

        this.updateGizmoVisuals();
    }

    updateGizmoVisuals() {
        if (!this.gizmoManager) return;

        this.gizmoManager.getChildMeshes().forEach(mesh => mesh.dispose());

        const gizmoSize = 1.5; // Larger than model for easier interaction

        switch (this.transformMode) {
            case 'translate':
                this.createTranslateGizmo(gizmoSize);
                break;
            case 'rotate':
                this.createRotateGizmo(gizmoSize);
                break;
            case 'scale':
                this.createScaleGizmo(gizmoSize);
                break;
        }
    }

    createTranslateGizmo(size) {
        this.createTranslateArrow('x', new Vector3(1, 0, 0), new Color3(1, 0, 0), size);
        this.createTranslateArrow('y', new Vector3(0, 1, 0), new Color3(0, 1, 0), size);
        this.createTranslateArrow('z', new Vector3(0, 0, 1), new Color3(0, 0, 1), size);
    }

    createTranslateArrow(axis, direction, color, size) {
        const shaft = MeshBuilder.CreateCylinder(`${axis}Shaft`, {
            height: size,
            diameter: 0.08
        }, this);
        shaft.parent = this.gizmoManager;
        shaft.position = direction.scale(size / 2);
        shaft.rotation = this.getRotationForDirection(direction);
        
        const shaftMaterial = new StandardMaterial(`${axis}ShaftMaterial`, this);
        shaftMaterial.diffuseColor = color;
        shaft.renderingGroupId = 1;
        shaftMaterial.emissiveColor = color.scale(0.4);
        shaft.material = shaftMaterial;
        shaft.isPointerBlocker = true;
        shaft.metadata = { axis, type: 'translate' };

        const head = MeshBuilder.CreateCylinder(`${axis}Head`, {
            height: 0.3,
            diameterTop: 0,
            diameterBottom: 0.25
        }, this);
        head.parent = this.gizmoManager;
        head.position = direction.scale(size);
        head.rotation = this.getRotationForDirection(direction);
        
        head.renderingGroupId = 1;
        const headMaterial = new StandardMaterial(`${axis}HeadMaterial`, this);
        headMaterial.diffuseColor = color;
        headMaterial.emissiveColor = color.scale(0.6);
        head.material = headMaterial;
        head.isPointerBlocker = true;
        head.metadata = { axis, type: 'translate' };

        this.setupGizmoInteraction(shaft);
        this.setupGizmoInteraction(head);
    }

    createRotateGizmo(size) {
        this.createRotateCircle('x', new Vector3(1, 0, 0), new Color3(1, 0, 0), size);
        this.createRotateCircle('y', new Vector3(0, 1, 0), new Color3(0, 1, 0), size);
        this.createRotateCircle('z', new Vector3(0, 0, 1), new Color3(0, 0, 1), size);
    }

    createRotateCircle(axis, normal, color, size) {
        const circle = MeshBuilder.CreateTorus(`${axis}Circle`, {
            diameter: size * 2,
            thickness: 0.08,
            tessellation: 32
        }, this);
        circle.parent = this.gizmoManager;
        
        if (axis === 'x') circle.rotation.z = Math.PI / 2;
        else if (axis === 'y') circle.rotation.x = Math.PI / 2;
        
        circle.renderingGroupId = 1;
        const material = new StandardMaterial(`${axis}CircleMaterial`, this);
        material.diffuseColor = color;
        material.emissiveColor = color.scale(0.4);
        material.alpha = 0.9;
        circle.material = material;
        circle.isPointerBlocker = true;
        circle.metadata = { axis, type: 'rotate' };

        this.setupGizmoInteraction(circle);
    }

    createScaleGizmo(size) {
        this.createScaleHandle('x', new Vector3(1, 0, 0), new Color3(1, 0, 0), size);
        this.createScaleHandle('y', new Vector3(0, 1, 0), new Color3(0, 1, 0), size);
        this.createScaleHandle('z', new Vector3(0, 0, 1), new Color3(0, 0, 1), size);
    }

    createScaleHandle(axis, direction, color, size) {
        const handle = MeshBuilder.CreateBox(`${axis}ScaleHandle`, {
            width: 0.3,
            height: 0.3,
            depth: 0.3
        }, this);
        handle.parent = this.gizmoManager;
        handle.position = direction.scale(size);
        
        handle.renderingGroupId = 1;
        const material = new StandardMaterial(`${axis}ScaleMaterial`, this);
        material.diffuseColor = color;
        material.emissiveColor = color.scale(0.5);
        handle.material = material;
        handle.isPointerBlocker = true;
        handle.metadata = { axis, type: 'scale' };

        this.setupGizmoInteraction(handle);
    }

    getRotationForDirection(direction) {
        if (direction.x === 1) return new Vector3(0, 0, Math.PI / 2);
        if (direction.y === 1) return new Vector3(0, 0, 0);
        if (direction.z === 1) return new Vector3(Math.PI / 2, 0, 0);
        return Vector3.Zero();
    }

    setupGizmoInteraction(mesh) {
        mesh.actionManager = new ActionManager(this);
        
        mesh.actionManager.registerAction(
            new ExecuteCodeAction(
                ActionManager.OnPointerOverTrigger,
                () => {
                    const material = mesh.material;
                    material.emissiveColor = new Color3(1, 1, 0);
                }
            )
        );

        mesh.actionManager.registerAction(
            new ExecuteCodeAction(
                ActionManager.OnPointerOutTrigger,
                () => {
                    const metadata = mesh.metadata;
                    let color;
                    if (metadata.axis === 'x') color = new Color3(1, 0, 0);
                    else if (metadata.axis === 'y') color = new Color3(0, 1, 0);
                    else if (metadata.axis === 'z') color = new Color3(0, 0, 1);
                    
                    mesh.material.emissiveColor = color.scale(0.3);
                }
            )
        );

        mesh.actionManager.registerAction(
            new ExecuteCodeAction(
                ActionManager.OnPickDownTrigger,
                () => {
                    this.startGizmoTransform(mesh.metadata.axis, mesh.metadata.type);
                }
            )
        );
    }

    startGizmoTransform(axis, type) {
        this.isTransforming = true;
        this.selectedAxis = axis;
        this.transformMode = type;
        this.originalPosition = this.selectedModelMesh.position.clone();
        this.originalRotation = this.selectedModelMesh.rotation.clone();
        this.originalScale = this.selectedModelMesh.scaling.clone();
        
        this.updateGizmoVisuals();
        
        console.log(`Started ${type} transform on ${axis} axis`);
    }

    updateTransformFromMouse(pointerInfo) {
        if (!this.isTransforming || !this.selectedModelMesh) return;

        const deltaX = pointerInfo.event.movementX || 0;
        const deltaY = pointerInfo.event.movementY || 0;

        const worldDelta = this.screenToWorldDelta(deltaX, deltaY);

        switch (this.transformMode) {
            case 'translate':
                this.updateTranslateFromWorldDelta(worldDelta);
                break;
            case 'rotate':
                this.updateRotateFromMouse(deltaX, deltaY);
                break;
            case 'scale':
                this.updateScaleFromMouse(deltaX, deltaY);
                break;
        }

        this.updateEditGUI();
    }

    screenToWorldDelta(deltaX, deltaY) {
        const cameraForward = this.camera.getDirection(Vector3.Forward());
        const cameraRight = Vector3.Cross(cameraForward, Vector3.Up());
        const cameraUp = Vector3.Cross(cameraRight, cameraForward);

        cameraForward.normalize();
        cameraRight.normalize();
        cameraUp.normalize();

        const moveSpeed = 0.05;
        const worldDelta = cameraRight.scale(deltaX * moveSpeed).add(cameraUp.scale(deltaY * moveSpeed));
        
        return worldDelta;
    }

    updateTranslateFromWorldDelta(worldDelta) {
        let moveSpeed = 0.05;
        
        if (this.engine.inputElement && this.engine.inputElement.ctrlKey) {
            moveSpeed *= 0.1;
        }

        switch (this.selectedAxis) {
            case 'x':
                this.selectedModelMesh.position.x += worldDelta.x * moveSpeed;
                break;
            case 'y':
                this.selectedModelMesh.position.y += worldDelta.y * moveSpeed;
                break;
            case 'z':
                this.selectedModelMesh.position.z += worldDelta.z * moveSpeed;
                break;
        }

        if (this.snappingEnabled) {
            const snap = this.snapIncrement.translate;
            this.selectedModelMesh.position.x = Math.round(this.selectedModelMesh.position.x / snap) * snap;
            this.selectedModelMesh.position.y = Math.round(this.selectedModelMesh.position.y / snap) * snap;
            this.selectedModelMesh.position.z = Math.round(this.selectedModelMesh.position.z / snap) * snap;
        }

        if (this.gizmoManager) {
            this.gizmoManager.position = this.selectedModelMesh.position.clone();
        }
    }

    updateRotateFromMouse(deltaX, deltaY) {
        let rotationSpeed = 0.02;
        
        if (this.engine.inputElement && this.engine.inputElement.ctrlKey) {
            rotationSpeed *= 0.1;
        }
        
        switch (this.selectedAxis) {
            case 'x':
                this.selectedModelMesh.rotation.x += deltaY * rotationSpeed;
                break;
            case 'y':
                this.selectedModelMesh.rotation.y += deltaX * rotationSpeed;
                break;
            case 'z':
                this.selectedModelMesh.rotation.z += deltaX * rotationSpeed;
                break;
        }

        if (this.snappingEnabled) {
            const snap = this.snapIncrement.rotate * Math.PI / 180;
            this.selectedModelMesh.rotation.x = Math.round(this.selectedModelMesh.rotation.x / snap) * snap;
            this.selectedModelMesh.rotation.y = Math.round(this.selectedModelMesh.rotation.y / snap) * snap;
            this.selectedModelMesh.rotation.z = Math.round(this.selectedModelMesh.rotation.z / snap) * snap;
        }
    }

    updateScaleFromMouse(deltaX, deltaY) {
        let scaleSpeed = 0.01;
        
        if (this.engine.inputElement && this.engine.inputElement.ctrlKey) {
            scaleSpeed *= 0.1;
        }
        
        const scaleFactor = 1 + (deltaX * scaleSpeed);

        switch (this.selectedAxis) {
            case 'x':
                this.selectedModelMesh.scaling.x *= scaleFactor;
                this.selectedModelMesh.scaling.x = Math.max(0.1, this.selectedModelMesh.scaling.x);
                break;
            case 'y':
                this.selectedModelMesh.scaling.y *= scaleFactor;
                this.selectedModelMesh.scaling.y = Math.max(0.1, this.selectedModelMesh.scaling.y);
                break;
            case 'z':
                this.selectedModelMesh.scaling.z *= scaleFactor;
                this.selectedModelMesh.scaling.z = Math.max(0.1, this.selectedModelMesh.scaling.z);
                break;
        }

        if (this.snappingEnabled) {
            const snap = this.snapIncrement.scale;
            this.selectedModelMesh.scaling.x = Math.round(this.selectedModelMesh.scaling.x / snap) * snap;
            this.selectedModelMesh.scaling.y = Math.round(this.selectedModelMesh.scaling.y / snap) * snap;
            this.selectedModelMesh.scaling.z = Math.round(this.selectedModelMesh.scaling.z / snap) * snap;
        }
    }

    endTransform() {
        this.isTransforming = false;
        this.transformStartPoint = null;
        this.selectedAxis = null;
    }

    handleKeyboardModeSwitch(keyboardInfo) {
        if (keyboardInfo.type !== 1) return;

        const oldMode = this.transformMode;

        switch(keyboardInfo.event.key.toLowerCase()) {
            case 't':
                this.transformMode = 'translate';
                this.showNotification(`Transform Mode: Translate (Move)`);
                break;
            case 'r':
                this.transformMode = 'rotate';
                this.showNotification(`Transform Mode: Rotate`);
                break;
            case 's':
                this.transformMode = 'scale';
                this.showNotification(`Transform Mode: Scale`);
                break;
            case 'escape':
                this.toggleEditMode();
                break;
        }

        if (oldMode !== this.transformMode && this.gizmoManager) {
            this.updateGizmoVisuals();
        }
    }

    deselectModel() {
        if (this.selectedModelMesh) {
            if (this.selectedModelMesh.material && this.selectedModelMesh.metadata.originalEmissive) {
                this.selectedModelMesh.material.emissiveColor = this.selectedModelMesh.metadata.originalEmissive;
            }
            
            if (typeof this.selectedModelMesh.metadata._originalPickable !== 'undefined') {
                this.selectedModelMesh.isPickable = this.selectedModelMesh.metadata._originalPickable;
                delete this.selectedModelMesh.metadata._originalPickable;
            }

            if (this.gizmoManager) {
                this.gizmoManager.dispose();
                this.gizmoManager = null;
            }
            
            this.selectedModelMesh = null;
            this.hideEditGUI();
        }
    }

    showEditGUI() {
        this.gui.rootContainer.children.forEach(child => {
            if (child.name !== 'controlPanel') {
                this.gui.removeControl(child);
            }
        });
        
        const editPanel = new GUI.Rectangle();
        editPanel.widthInPixels = 160;
        editPanel.heightInPixels = 180;
        editPanel.horizontalAlignment = GUI.Rectangle.HORIZONTAL_ALIGNMENT_RIGHT;
        editPanel.verticalAlignment = GUI.Rectangle.VERTICAL_ALIGNMENT_TOP;
        editPanel.topInPixels = 10;
        editPanel.rightInPixels = 10;
        editPanel.color = '#333';
        editPanel.thickness = 1;
        editPanel.background = '#1a1a1a';
        editPanel.alpha = 0.95;
        editPanel.cornerRadius = 2;

        const title = new GUI.TextBlock();
        title.text = this.selectedModelMesh.metadata.modelData.name;
        title.color = '#ffffff';
        title.fontSize = 10;
        title.fontWeight = 'bold';
        title.paddingBottom = 3;
        editPanel.addControl(title);

        const modePanel = new GUI.StackPanel();
        modePanel.isVertical = false;
        modePanel.heightInPixels = 24;
        modePanel.topInPixels = 18;
        modePanel.paddingTop = 2;
        editPanel.addControl(modePanel);

        const translateBtn = this.createModeButton('Move', 'translate', '#4CAF50');
        modePanel.addControl(translateBtn);

        const rotateBtn = this.createModeButton('Rotate', 'rotate', '#2196F3');
        modePanel.addControl(rotateBtn);

        const scaleBtn = this.createModeButton('Scale', 'scale', '#FF9800');
        modePanel.addControl(scaleBtn);

        const valuesPanel = new GUI.Rectangle();
        valuesPanel.widthInPixels = 140;
        valuesPanel.heightInPixels = 50;
        valuesPanel.topInPixels = 48;
        valuesPanel.color = '#555';
        valuesPanel.thickness = 1;
        valuesPanel.background = '#2a2a2a';
        editPanel.addControl(valuesPanel);

        const positionText = new GUI.TextBlock();
        positionText.color = '#ffffff';
        positionText.fontSize = 7;
        positionText.topInPixels = 3;
        positionText.leftInPixels = 5;
        valuesPanel.addControl(positionText);

        const rotationText = new GUI.TextBlock();
        rotationText.color = '#ffffff';
        rotationText.fontSize = 7;
        rotationText.topInPixels = 18;
        rotationText.leftInPixels = 5;
        valuesPanel.addControl(rotationText);

        const scaleText = new GUI.TextBlock();
        scaleText.color = '#ffffff';
        scaleText.fontSize = 7;
        scaleText.topInPixels = 33;
        scaleText.leftInPixels = 5;
        valuesPanel.addControl(scaleText);

        const snapPanel = new GUI.StackPanel();
        snapPanel.isVertical = false;
        snapPanel.heightInPixels = 20;
        snapPanel.topInPixels = 105;
        snapPanel.leftInPixels = 5;
        editPanel.addControl(snapPanel);

        const snapLabel = new GUI.TextBlock();
        snapLabel.text = 'Snap:';
        snapLabel.color = '#ffffff';
        snapLabel.fontSize = 8;
        snapLabel.widthInPixels = 35;
        snapPanel.addControl(snapLabel);

        const snapBtn = this.createButton('OFF', () => this.toggleSnapping());
        snapBtn.widthInPixels = 40;
        snapBtn.heightInPixels = 16;
        snapPanel.addControl(snapBtn);

        const instructions = new GUI.TextBlock();
        instructions.text = 'T:Move R:Rotate S:Scale\nCtrl:Precision ESC:Exit';
        instructions.color = '#cccccc';
        instructions.fontSize = 7;
        instructions.textHorizontalAlignment = GUI.Control.HORIZONTAL_ALIGNMENT_LEFT;
        instructions.topInPixels = 130;
        instructions.leftInPixels = 5;
        editPanel.addControl(instructions);

        const finishBtn = this.createButton('Finish', () => this.toggleEditMode());
        finishBtn.widthInPixels = 60;
        finishBtn.heightInPixels = 18;
        finishBtn.topInPixels = 155;
        finishBtn.leftInPixels = 50;
        editPanel.addControl(finishBtn);

        this.gui.addControl(editPanel);
        
        this.currentEditPanel = editPanel;
        this.currentPositionText = positionText;
        this.currentRotationText = rotationText;
        this.currentScaleText = scaleText;
        this.snapButton = snapBtn;
        
        this.updateEditGUI();
    }

    createModeButton(label, mode, color) {
        const button = this.createButton(label, () => {
            this.transformMode = mode;
            this.updateGizmoVisuals();
            this.updateEditGUI();
            this.showNotification(`Switched to ${mode} mode`);
        });
        
        button.widthInPixels = 40;
        button.heightInPixels = 18;
        button.fontSize = 7;
        
        return button;
    }

    toggleSnapping() {
        this.snappingEnabled = !this.snappingEnabled;
        this.snapButton.textBlock.text = this.snappingEnabled ? 'ON' : 'OFF';
        this.showNotification(`Snapping ${this.snappingEnabled ? 'enabled' : 'disabled'}`);
    }

    updateEditGUI() {
        if (!this.selectedModelMesh) return;

        const pos = this.selectedModelMesh.position;
        const rot = this.selectedModelMesh.rotation;
        const scl = this.selectedModelMesh.scaling;

        if (this.currentPositionText) {
            this.currentPositionText.text = `Location: X: ${pos.x.toFixed(2)}  Y: ${pos.y.toFixed(2)}  Z: ${pos.z.toFixed(2)}`;
        }

        if (this.currentRotationText) {
            this.currentRotationText.text = `Rotation: X: ${(rot.x * 180/Math.PI).toFixed(1)}°  Y: ${(rot.y * 180/Math.PI).toFixed(1)}°  Z: ${(rot.z * 180/Math.PI).toFixed(1)}°`;
        }

        if (this.currentScaleText) {
            this.currentScaleText.text = `Scale: X: ${scl.x.toFixed(2)}  Y: ${scl.y.toFixed(2)}  Z: ${scl.z.toFixed(2)}`;
        }
    }

    hideEditGUI() {
        if (this.currentEditPanel) {
            this.gui.removeControl(this.currentEditPanel);
            this.currentEditPanel = null;
            this.currentPositionText = null;
            this.currentRotationText = null;
            this.currentScaleText = null;
        }
    }
}
