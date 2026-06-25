import axios from 'axios';

class ApiService {
    constructor() {
        this.baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
        this.client = axios.create({
            baseURL: this.baseURL,
            timeout: 10000,
            headers: {
                'Content-Type': 'application/json'
            }
        });
    }

    async getExhibits() {
        try {
            const response = await this.client.get('/exhibits');
            return response.data;
        } catch (error) {
            console.error('Error fetching exhibits:', error);
            throw error;
        }
    }

    async getExhibitById(id) {
        try {
            const response = await this.client.get(`/exhibits/${id}`);
            return response.data;
        } catch (error) {
            console.error('Error fetching exhibit:', error);
            throw error;
        }
    }

    async getMuseumInfo() {
        try {
            const response = await this.client.get('/museum/info');
            return response.data;
        } catch (error) {
            console.error('Error fetching museum info:', error);
            throw error;
        }
    }

    async getModels() {
        try {
            const response = await this.client.get('/models');
            return response.data;
        } catch (error) {
            console.error('Error fetching models:', error);
            throw error;
        }
    }

    async getModelsForExhibits() {
        try {
            const response = await this.client.get('/models/for-exhibits');
            return response.data;
        } catch (error) {
            console.error('Error fetching models for exhibits:', error);
            throw error;
        }
    }

    getModelDownloadUrl(modelId) {
        // Use .glb endpoint so BabylonJS SceneLoader can detect the file type
        return `${this.baseURL}/models/${modelId}/file.glb`;
    }
}

export { ApiService };
