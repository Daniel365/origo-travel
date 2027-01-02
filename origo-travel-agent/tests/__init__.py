import os

# 测试不读任何 .env 文件、不写日志文件；必须在 import app.* 之前设置
os.environ["ENVIRONMENT"] = "test"
os.environ["LOG_FILE"] = ""
os.environ["LOG_LEVEL"] = "WARNING"
os.environ["AI_PROVIDER"] = "mock"
