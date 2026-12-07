"""全局服务实例（由应用 lifespan 启动）。"""
from .comfyui_client import ComfyUIClient
from .openai_client import openai_compatible
from .task_queue import TaskQueue

comfyui = ComfyUIClient()
task_queue = TaskQueue(comfyui)
