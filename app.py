import os
import time
import base64
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app)

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('.', path)

@app.route('/upload_to_drive', methods=['POST'])
def upload_to_drive():
    try:
        data = request.json
        image_data = data.get('image', '')
        
        if not image_data:
            return jsonify({'success': False, 'error': 'No image data provided'})

        # Clean the base64 string
        if ',' in image_data:
            image_data = image_data.split(',')[1]

        # Forward directly to the user's Google Apps Script Web App
        import requests
        script_url = "https://script.google.com/macros/s/AKfycbxWtqYV8XPrzYxKb_cN0nTh1lOOmJzwSpU2ZKNIVgM1bupX9ikZGiR4tZMuIGNIwqxEkQ/exec"
        
        payload = {'image': image_data}
        
        # Let's add a small timeout to avoid hanging forever
        response = requests.post(script_url, json=payload, timeout=30)
        
        if response.status_code == 200:
            try:
                result = response.json()
                return jsonify({'success': True, 'file_url': result.get('url')})
            except Exception as e:
                return jsonify({'success': False, 'error': 'Failed to parse Apps Script response.'})
        else:
            return jsonify({'success': False, 'error': f"Apps Script returned {response.status_code}"})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

if __name__ == '__main__':
    app.run(port=5001, debug=True)
