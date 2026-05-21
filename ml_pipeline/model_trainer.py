import os
import pickle
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.tree import DecisionTreeClassifier
from sklearn.linear_model import LinearRegression
from sklearn.metrics import accuracy_score, classification_report, mean_absolute_error, r2_score

# ----------------------------------------------------
# 1. DATA GENERATION PIPELINE (PHYSICAL SIMULATION)
# ----------------------------------------------------
def generate_weather_dataset(num_samples=6000, seed=42):
    """
    Generates a physically consistent weather dataset using meteorology principles.
    This guarantees that ML models learn genuine relationships between pressure,
    humidity, wind speed, cloud cover, and precipitation.
    """
    np.random.seed(seed)
    print(f"Generating {num_samples} physically realistic weather observations...")

    # Primary meteorology variables
    # Temperature: seasonal variation centered around 18C, range -10C to 42C
    temperature = np.random.normal(18, 10, num_samples)
    temperature = np.clip(temperature, -10, 42)
    
    # Humidity: range 10% to 100%
    humidity = np.random.uniform(15, 100, num_samples)
    
    # Atmospheric Pressure: centered around 1013 hPa, range 975 hPa to 1038 hPa
    # Low pressure is physically associated with precipitation/storms
    pressure = np.random.normal(1013, 8, num_samples)
    pressure = np.clip(pressure, 975, 1038)
    
    # Wind Speed: range 0 to 60 km/h
    wind_speed = np.random.exponential(12, num_samples)
    wind_speed = np.clip(wind_speed, 0, 60)

    # Secondary atmospheric variables (correlated physically)
    
    # Cloud Cover (%) - highly correlated with Humidity
    cloud_cover = humidity * 1.15 - 20 + np.random.normal(0, 10, num_samples)
    cloud_cover = np.clip(cloud_cover, 0, 100)
    
    # Visibility (km) - decreases when humidity and cloud cover are high
    visibility = 20.0 * (1.0 - (cloud_cover / 100.0) * 0.45) * (1.0 - (humidity / 100.0) * 0.35)
    visibility += np.random.normal(0, 1.5, num_samples)
    visibility = np.clip(visibility, 0.5, 20.0)
    
    # Dew Point (C) - physically calculated: DewPoint = Temp - ((100 - Humidity)/5)
    dew_point = temperature - ((100.0 - humidity) / 5.0) + np.random.normal(0, 0.5, num_samples)
    dew_point = np.minimum(dew_point, temperature) # Dew point cannot exceed dry bulb temperature
    
    # UV Index (0-11) - high under clear skies and warm temperatures, 0 under full cover
    uv_index = (temperature + 10) / 4.0 * (1.0 - (cloud_cover / 100.0) * 0.8)
    uv_index += np.random.normal(0, 0.5, num_samples)
    uv_index = np.clip(uv_index, 0, 11)

    # Precipitation (mm/h)
    # Physically occurs when atmospheric pressure drops below 1016 hPa AND humidity is high (>60%)
    precipitation = np.zeros(num_samples)
    for i in range(num_samples):
        if humidity[i] > 60 and pressure[i] < 1016:
            # Scale precipitation based on how low the pressure is and how high the humidity is
            precip_scale = (humidity[i] - 60) * 0.25 * (1016 - pressure[i]) * 0.08
            precipitation[i] = np.random.exponential(precip_scale) + np.random.uniform(0, 1.5)
            # Add storm reinforcement for low pressure and high wind
            if pressure[i] < 995 and wind_speed[i] > 30:
                precipitation[i] += np.random.uniform(10, 25)
        else:
            # Occasional light drizzle on highly humid cloudy days
            if humidity[i] > 85 and cloud_cover[i] > 80 and np.random.rand() > 0.7:
                precipitation[i] = np.random.uniform(0.1, 1.5)
                
    precipitation = np.clip(precipitation, 0, 55)

    # Label target 1: Weather Condition classification
    # Sunny, Cloudy, Rainy, Stormy
    weather_condition = []
    rain_prediction = []
    
    for i in range(num_samples):
        if wind_speed[i] > 26 and precipitation[i] > 5.0 and cloud_cover[i] > 65:
            weather_condition.append("Stormy")
            rain_prediction.append(1)
        elif precipitation[i] > 0.15 and cloud_cover[i] > 40:
            weather_condition.append("Rainy")
            rain_prediction.append(1)
        elif cloud_cover[i] > 38:
            weather_condition.append("Cloudy")
            rain_prediction.append(0)
        else:
            weather_condition.append("Sunny")
            rain_prediction.append(0)

    # Regressors: Tomorrow's temperature and humidity forecasts
    # Tomorrow's values depend on today's state, plus atmospheric trends
    tomorrow_temp = temperature + np.random.normal(0, 2.5, num_samples)
    # If pressure is falling and cloud cover is high, temperature drops tomorrow (cold front)
    tomorrow_temp += (pressure - 1013) * 0.08 - (cloud_cover / 100.0) * 2.0
    tomorrow_temp = np.clip(tomorrow_temp, -12, 45)

    tomorrow_humidity = humidity + np.random.normal(0, 8, num_samples)
    # If pressure drops, humidity tomorrow increases
    tomorrow_humidity += (1013 - pressure) * 0.65
    tomorrow_humidity = np.clip(tomorrow_humidity, 10, 100)

    # Compile DataFrame
    data = pd.DataFrame({
        "Wind_Speed": wind_speed,
        "Temperature": temperature,
        "Humidity": humidity,
        "Pressure": pressure,
        "Visibility": visibility,
        "Cloud_Cover": cloud_cover,
        "Dew_Point": dew_point,
        "UV_Index": uv_index,
        "Precipitation": precipitation,
        "Weather_Condition": weather_condition,
        "Rain_Prediction": rain_prediction,
        "Tomorrow_Temp": tomorrow_temp,
        "Tomorrow_Humidity": tomorrow_humidity
    })
    
    return data

# ----------------------------------------------------
# 2. MODEL TRAINING PIPELINE
# ----------------------------------------------------
def train_and_save_models():
    # 1. Get data
    df = generate_weather_dataset(num_samples=7000)
    
    # Save CSV for transparency and audits
    os.makedirs("backend/ml_pipeline", exist_ok=True)
    df.to_csv("backend/ml_pipeline/historical_weather_data.csv", index=False)
    print("Saved historical_weather_data.csv in backend/ml_pipeline/")

    # Define feature columns
    features = [
        "Wind_Speed", "Temperature", "Humidity", "Pressure", 
        "Visibility", "Cloud_Cover", "Dew_Point", "UV_Index", "Precipitation"
    ]
    
    X = df[features]
    
    # Targets
    y_cond = df["Weather_Condition"]
    y_rain = df["Rain_Prediction"]
    y_temp = df["Tomorrow_Temp"]
    y_humid = df["Tomorrow_Humidity"]

    # Scale the inputs
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Splitting into training and validation sets (80-20)
    X_train, X_test, y_train_cond, y_test_cond = train_test_split(X_scaled, y_cond, test_size=0.2, random_state=42)
    _, _, y_train_rain, y_test_rain = train_test_split(X_scaled, y_rain, test_size=0.2, random_state=42)
    _, _, y_train_temp, y_test_temp = train_test_split(X_scaled, y_temp, test_size=0.2, random_state=42)
    _, _, y_train_humid, y_test_humid = train_test_split(X_scaled, y_humid, test_size=0.2, random_state=42)

    print("\n--- Training Model 1: Weather Condition Classifier ---")
    # Compare Decision Tree and Random Forest
    dt_clf = DecisionTreeClassifier(max_depth=6, random_state=42)
    dt_clf.fit(X_train, y_train_cond)
    dt_acc = accuracy_score(y_test_cond, dt_clf.predict(X_test))
    
    rf_clf = RandomForestClassifier(n_estimators=100, max_depth=12, random_state=42)
    rf_clf.fit(X_train, y_train_cond)
    rf_acc = accuracy_score(y_test_cond, rf_clf.predict(X_test))
    
    print(f"Decision Tree Accuracy: {dt_acc*100:.2f}%")
    print(f"Random Forest Accuracy: {rf_acc*100:.2f}%")
    
    # We will save the Random Forest Classifier
    best_cond_model = rf_clf
    print("\nWeather Classifier Classification Report:")
    print(classification_report(y_test_cond, best_cond_model.predict(X_test)))

    print("\n--- Training Model 2: Rain Probability Classifier ---")
    rf_rain = RandomForestClassifier(n_estimators=100, max_depth=10, random_state=42)
    rf_rain.fit(X_train, y_train_rain)
    rain_acc = accuracy_score(y_test_rain, rf_rain.predict(X_test))
    print(f"Rain Classifier Accuracy: {rain_acc*100:.2f}%")

    print("\n--- Training Model 3: Tomorrow's Temperature Regressor ---")
    # Compare Linear Regression and Random Forest Regressor
    lr_temp = LinearRegression()
    lr_temp.fit(X_train, y_train_temp)
    lr_r2 = r2_score(y_test_temp, lr_temp.predict(X_test))
    
    rf_temp = RandomForestRegressor(n_estimators=100, max_depth=10, random_state=42)
    rf_temp.fit(X_train, y_train_temp)
    rf_r2 = r2_score(y_test_temp, rf_temp.predict(X_test))
    
    print(f"Linear Regression R2: {lr_r2:.4f}")
    print(f"Random Forest Regressor R2: {rf_r2:.4f}")
    
    temp_mae = mean_absolute_error(y_test_temp, rf_temp.predict(X_test))
    print(f"Temp Regressor Mean Absolute Error: {temp_mae:.2f}°C")

    print("\n--- Training Model 4: Tomorrow's Humidity Regressor ---")
    rf_humid = RandomForestRegressor(n_estimators=100, max_depth=10, random_state=42)
    rf_humid.fit(X_train, y_train_humid)
    humid_r2 = r2_score(y_test_humid, rf_humid.predict(X_test))
    humid_mae = mean_absolute_error(y_test_humid, rf_humid.predict(X_test))
    print(f"Humidity Regressor R2: {humid_r2:.4f}")
    print(f"Humidity Regressor Mean Absolute Error: {humid_mae:.2f}%")

    # Save all models & scaler using pickle
    models_dir = "backend/models"
    os.makedirs(models_dir, exist_ok=True)
    
    with open(f"{models_dir}/scaler.pkl", "wb") as f:
        pickle.dump(scaler, f)
    with open(f"{models_dir}/weather_classifier.pkl", "wb") as f:
        pickle.dump(best_cond_model, f)
    with open(f"{models_dir}/rain_classifier.pkl", "wb") as f:
        pickle.dump(rf_rain, f)
    with open(f"{models_dir}/temp_regressor.pkl", "wb") as f:
        pickle.dump(rf_temp, f)
    with open(f"{models_dir}/humidity_regressor.pkl", "wb") as f:
        pickle.dump(rf_humid, f)
        
    print(f"\nSuccessfully serialized all models and the scaler to: {models_dir}/")
    
    # Store performance metadata so Flask can display model health metrics in the UI
    model_metrics = {
        "classifier_accuracy": float(rf_acc),
        "rain_accuracy": float(rain_acc),
        "temp_r2": float(rf_r2),
        "temp_mae": float(temp_mae),
        "humidity_r2": float(humid_r2),
        "humidity_mae": float(humid_mae)
    }
    
    with open(f"{models_dir}/metrics.pkl", "wb") as f:
        pickle.dump(model_metrics, f)
    print("Serialized models metrics metadata to metrics.pkl.")

if __name__ == "__main__":
    train_and_save_models()
