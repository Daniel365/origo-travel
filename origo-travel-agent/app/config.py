"""
应用配置

pydantic-settings 从环境变量与 .env.{ENVIRONMENT} 读取（契约第 8 节）。
环境文件不存在时回退 .env；路径相对项目根目录解析，与启动时的 cwd 无关。
"""

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

from app.constants import APP_VERSION

ROOT_DIR = Path(__file__).resolve().parent.parent


def get_env_file() -> str:
    """根据 ENVIRONMENT 选择 .env 文件"""
    env = os.getenv("ENVIRONMENT", "development").lower()
    env_file = ROOT_DIR / f".env.{env}"
    if not env_file.exists():
        env_file = ROOT_DIR / ".env"
    return str(env_file)


class Settings(BaseSettings):
    """应用配置"""

    model_config = SettingsConfigDict(
        env_file=get_env_file(),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "origo-travel-agent"
    app_version: str = APP_VERSION
    environment: str = "development"

    host: str = "0.0.0.0"
    port: int = 3100
    workers: int = 1

    # 服务间签名密钥，必须与 Nest 侧 AGENT_API_KEY 一致。留空 = 所有签名接口 401（fail-closed）
    backend_api_key: str = ""

    # mock | openai
    ai_provider: str = "mock"
    ai_api_key: str = ""
    ai_api_base: str = "https://api.openai.com/v1"
    ai_model: str = "gpt-4o-mini"
    ai_timeout: int = 60
    ai_temperature: float = 0.4

    # 逗号分隔的精确 Origin 白名单。留空 = 不装 CORS 中间件（调用方是服务端直连）
    cors_allow_origins: str = ""

    # 内容审核（判定引擎无状态，只读本地词表）
    audit_mode: str = "rule"
    audit_words_file: str = "app/data/sensitive_words.json"
    audit_reject_levels: str = "high"
    audit_approve_levels: str = ""
    audit_contact_guard: bool = True
    audit_repeat_guard: bool = True
    audit_leet_normalize: bool = False

    log_level: str = "INFO"
    log_file: str = "logs/agent.log"


@lru_cache()
def get_settings() -> Settings:
    """获取配置实例（带缓存）"""
    return Settings()


settings = get_settings()
