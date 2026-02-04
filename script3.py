import math

def calculate_area(radius):
    return math.pi * radius ** 2

def calculate_circumference(radius):
    return 2 * math.pi * radius

def main():
    radius = 5
    area = calculate_area(radius)
    circumference = calculate_circumference(radius)
    
    print(f"Circle with radius {radius}:")
    print(f"Area: {area:.2f}")
    print(f"Circumference: {circumference:.2f}")
    print("This is script3.py with math calculations.")

if __name__ == "__main__":
    main()