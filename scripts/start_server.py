#!/usr/bin/env python3
"""
Startup script for the Flask backend server.
This provides a clean way to start the server with proper error handling.
"""
import sys
import os

# Add the scripts directory to Python path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

def main():
    print("=" * 60)
    print("Starting AI Voice Chatbot Flask Backend")
    print("=" * 60)
    
    try:
        # Check Python version
        if sys.version_info < (3, 8):
            print("ERROR: Python 3.8 or higher is required")
            print(f"Current version: {sys.version}")
            sys.exit(1)
        
        # Check if required packages are installed
        required_packages = [
            'flask',
            'flask_cors',
            'sklearn',
            'gtts',
        ]
        
        missing_packages = []
        for package in required_packages:
            try:
                __import__(package)
            except ImportError:
                missing_packages.append(package)
        
        if missing_packages:
            print("\nERROR: Missing required packages:")
            for pkg in missing_packages:
                print(f"  - {pkg}")
            print("\nPlease install dependencies:")
            print("  pip install -r requirements.txt")
            sys.exit(1)
        
        print("\n✓ Python version:", sys.version.split()[0])
        print("✓ All required packages installed")
        print("\nStarting server on http://127.0.0.1:8000")
        print("Press CTRL+C to stop the server\n")
        
        # Import and run the server
        import server
        
    except KeyboardInterrupt:
        print("\n\nServer stopped by user")
        sys.exit(0)
    except Exception as e:
        print(f"\nERROR: Failed to start server: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()
