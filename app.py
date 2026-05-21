import os
import pickle
import sqlite3
from datetime import datetime
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify, render_template

app = Flask(
    __name__, 
    template_folder=os.path.abspath(os.path.join(os.path.dirname(__file__), 'templates')),
    static_folder=os.path.abspath(os.path.join(os.path.dirname(__file__), 'static'))
)

# Database file path
DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), 'database.db'))
MODELS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), 'models'))

# Global references for ML models
SCALER = None
WEATHER_CLF = None
RAIN_CLF = None
TEMP_REG = None
HUMID_REG = None
MODEL_METRICS = None

# ----------------------------------------------------
# 1. DATABASE MANAGEMENT
# ----------------------------------------------------
def init_db():
    """Initializes the SQLite database with history tables."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS predictions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            location TEXT,
            wind_speed REAL NOT NULL,
            temperature REAL NOT NULL,
            humidity REAL NOT NULL,
            pressure REAL NOT NULL,
            visibility REAL NOT NULL,
            cloud_cover REAL NOT NULL,
            dew_point REAL NOT NULL,
            uv_index REAL NOT NULL,
            precipitation REAL NOT NULL,
            predicted_condition TEXT NOT NULL,
            rain_probability REAL NOT NULL,
            tomorrow_temp REAL NOT NULL,
            tomorrow_humidity REAL NOT NULL
        )
    """)
    conn.commit()
    conn.close()
    print("SQLite database initialized successfully.")

def get_db_connection():
    """Helper to get a thread-safe connection to the SQLite database."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# ----------------------------------------------------
# 2. MODEL LOADER
# ----------------------------------------------------
def load_models():
    """Loads all trained models, scaling parameters, and validation metrics from pickles."""
    global SCALER, WEATHER_CLF, RAIN_CLF, TEMP_REG, HUMID_REG, MODEL_METRICS
    
    try:
        scaler_path = os.path.join(MODELS_DIR, 'scaler.pkl')
        weather_path = os.path.join(MODELS_DIR, 'weather_classifier.pkl')
        rain_path = os.path.join(MODELS_DIR, 'rain_classifier.pkl')
        temp_path = os.path.join(MODELS_DIR, 'temp_regressor.pkl')
        humid_path = os.path.join(MODELS_DIR, 'humidity_regressor.pkl')
        metrics_path = os.path.join(MODELS_DIR, 'metrics.pkl')

        with open(scaler_path, 'rb') as f:
            SCALER = pickle.load(f)
        with open(weather_path, 'rb') as f:
            WEATHER_CLF = pickle.load(f)
        with open(rain_path, 'rb') as f:
            RAIN_CLF = pickle.load(f)
        with open(temp_path, 'rb') as f:
            TEMP_REG = pickle.load(f)
        with open(humid_path, 'rb') as f:
            HUMID_REG = pickle.load(f)
        with open(metrics_path, 'rb') as f:
            MODEL_METRICS = pickle.load(f)
            
        print("All pickle ML models loaded successfully.")
    except Exception as e:
        print(f"CRITICAL ERROR: Failed to load trained models from pickle. Error: {e}")
        print("Please verify that backend/ml_pipeline/model_trainer.py has run successfully first.")

# ----------------------------------------------------
# 3. ENDPOINTS
# ----------------------------------------------------

@app.route('/')
def home():
    """Serves the main Weather Prediction Glassmorphic Dashboard."""
    return render_template('index.html')

@app.route('/api/metrics', methods=['GET'])
def get_metrics():
    """Endpoint to return cached model training metrics for dashboard visual status."""
    if MODEL_METRICS is None:
        return jsonify({"status": "error", "message": "ML models are not loaded"}), 500
    return jsonify({"status": "success", "metrics": MODEL_METRICS})

@app.route('/api/history', methods=['GET'])
def get_history():
    """Fetches the last 25 logged predictions from SQLite to display trends & logs."""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM predictions ORDER BY id DESC LIMIT 25")
        rows = cursor.fetchall()
        conn.close()
        
        history = []
        for row in rows:
            history.append({
                "id": row["id"],
                "timestamp": row["timestamp"],
                "location": row["location"] or "Manual Override",
                "wind_speed": row["wind_speed"],
                "temperature": row["temperature"],
                "humidity": row["humidity"],
                "pressure": row["pressure"],
                "visibility": row["visibility"],
                "cloud_cover": row["cloud_cover"],
                "dew_point": row["dew_point"],
                "uv_index": row["uv_index"],
                "precipitation": row["precipitation"],
                "predicted_condition": row["predicted_condition"],
                "rain_probability": row["rain_probability"],
                "tomorrow_temp": row["tomorrow_temp"],
                "tomorrow_humidity": row["tomorrow_humidity"]
            })
            
        return jsonify({"status": "success", "history": history})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/history/delete', methods=['POST'])
def delete_history():
    """Deletes a specific prediction log by ID."""
    data = request.get_json() or {}
    record_id = data.get("id")
    
    if not record_id:
        return jsonify({"status": "error", "message": "Missing record ID"}), 400
        
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM predictions WHERE id = ?", (record_id,))
        conn.commit()
        conn.close()
        return jsonify({"status": "success", "message": f"Record {record_id} deleted."})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/api/predict', methods=['POST'])
def predict():
    """
    Main prediction endpoint.
    Accepts 9 input features, scales them, executes ML predictions,
    stores records in SQLite, and returns results.
    """
    if None in (SCALER, WEATHER_CLF, RAIN_CLF, TEMP_REG, HUMID_REG):
        return jsonify({"status": "error", "message": "ML models are not loaded in backend."}), 500

    data = request.get_json() or {}
    
    # 1. Inputs extraction & strict type/range validation
    try:
        wind_speed = float(data.get("wind_speed", 0))
        temperature = float(data.get("temperature", 0))
        humidity = float(data.get("humidity", 0))
        pressure = float(data.get("pressure", 1013))
        visibility = float(data.get("visibility", 10))
        cloud_cover = float(data.get("cloud_cover", 0))
        dew_point = float(data.get("dew_point", 0))
        uv_index = float(data.get("uv_index", 0))
        precipitation = float(data.get("precipitation", 0))
        location = data.get("location", "").strip() or None
    except (ValueError, TypeError):
        return jsonify({"status": "error", "message": "Invalid parameter values. All meteorological fields must be numbers."}), 400

    # Range and logic checks
    errors = []
    if not (0 <= wind_speed <= 200):
        errors.append("Wind speed must be between 0 and 200 km/h.")
    if not (-50 <= temperature <= 60):
        errors.append("Temperature must be between -50°C and 60°C.")
    if not (0 <= humidity <= 100):
        errors.append("Humidity must be between 0% and 100%.")
    if not (900 <= pressure <= 1100):
        errors.append("Atmospheric pressure must be between 900 hPa and 1100 hPa.")
    if not (0 <= visibility <= 50):
        errors.append("Visibility must be between 0 and 50 km.")
    if not (0 <= cloud_cover <= 100):
        errors.append("Cloud cover must be between 0% and 100%.")
    if not (-50 <= dew_point <= 60):
        errors.append("Dew point must be between -50°C and 60°C.")
    if dew_point > temperature:
        errors.append(f"Dew point ({dew_point}°C) cannot exceed temperature ({temperature}°C). This violates thermodynamic laws.")
    if not (0 <= uv_index <= 16):
        errors.append("UV Index must be between 0 and 16.")
    if not (0 <= precipitation <= 200):
        errors.append("Precipitation must be between 0 and 200 mm/h.")

    if errors:
        return jsonify({"status": "error", "message": "Input validation failed.", "errors": errors}), 400

    try:
        # 2. Reshape and scale input features for Scikit-learn
        feature_vector = np.array([[
            wind_speed, temperature, humidity, pressure, 
            visibility, cloud_cover, dew_point, uv_index, precipitation
        ]])
        
        scaled_vector = SCALER.transform(feature_vector)
        
        # 3. Model Inference
        # Condition Classifier
        predicted_condition = WEATHER_CLF.predict(scaled_vector)[0]
        
        # Rain Classifier Probability (index 1 is chances of Rain (1))
        rain_probs = RAIN_CLF.predict_proba(scaled_vector)[0]
        rain_probability = float(rain_probs[1] * 100) # Convert to percentage
        
        # Tomorrow Temperature
        tomorrow_temp = float(TEMP_REG.predict(scaled_vector)[0])
        
        # Tomorrow Humidity
        tomorrow_humidity = float(HUMID_REG.predict(scaled_vector)[0])
        tomorrow_humidity = np.clip(tomorrow_humidity, 10.0, 100.0) # physical bounds

        # 4. Persistence in history database
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO predictions (
                timestamp, location, wind_speed, temperature, humidity, pressure,
                visibility, cloud_cover, dew_point, uv_index, precipitation,
                predicted_condition, rain_probability, tomorrow_temp, tomorrow_humidity
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            timestamp, location, wind_speed, temperature, humidity, pressure,
            visibility, cloud_cover, dew_point, uv_index, precipitation,
            predicted_condition, rain_probability, tomorrow_temp, tomorrow_humidity
        ))
        conn.commit()
        record_id = cursor.lastrowid
        conn.close()

        # 5. Compile response structure
        return jsonify({
            "status": "success",
            "prediction_id": record_id,
            "timestamp": timestamp,
            "location": location,
            "predictions": {
                "weather_condition": predicted_condition,
                "rain_probability": round(rain_probability, 1),
                "tomorrow_temperature": round(tomorrow_temp, 1),
                "tomorrow_humidity": round(tomorrow_humidity, 1)
            },
            "model_metrics": MODEL_METRICS
        })

    except Exception as e:
        return jsonify({"status": "error", "message": f"Prediction computation failed: {str(e)}"}), 500

# ----------------------------------------------------
# 4. INITIALIZATION BLOCK
# ----------------------------------------------------
init_db()
load_models()

if __name__ == '__main__':
    # Listen on localhost:5001 to avoid conflicts with common port 5000 (often bound by macOS Airplay Receiver)
    app.run(host='127.0.0.1', port=5001, debug=True)
