# asl_now.json.gz

Hand landmarks (no images) for the 24 still ASL letters, 1,874 samples. J and Z are left out: they are
movements, so one frame cannot show them.

- Source: [ASLNow! by sid220](https://huggingface.co/datasets/sid220/asl-now-fingerspelling), revision `9b3c96ae0adb7744a2c9fc72692842e6b3e25e33`
- License: MIT, as declared on the dataset card
- Changes: x and z multiplied by 4/3 so all axes use the same unit (the image height), then rounded to 4 decimals.
  The source does not record the camera's shape; 4:3 is our estimate, from which shape keeps bone lengths most consistent.
