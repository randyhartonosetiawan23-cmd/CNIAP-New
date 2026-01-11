import numpy as np
from PIL import Image
import os

def create_noise_texture(width=512, height=512, opacity=0.05):
    # Generate random noise
    noise = np.random.randint(0, 255, (height, width, 3), dtype=np.uint8)
    
    # Create an image from the array
    img = Image.fromarray(noise, 'RGB')
    
    # Add alpha channel for opacity
    img = img.convert("RGBA")
    datas = img.getdata()
    
    newData = []
    for item in datas:
        newData.append((item[0], item[1], item[2], int(255 * opacity)))
        
    img.putdata(newData)
    
    # Save
    output_path = "/home/shin/deploy/campus-nms/frontend/public/noise.png"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    img.save(output_path, "PNG")
    print(f"Created noise texture at {output_path}")

if __name__ == "__main__":
    create_noise_texture()
