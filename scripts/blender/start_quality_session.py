"""Start the installed local Blender MCP add-on in an isolated Blender instance."""
import bpy
import importlib.util
import os

path = os.path.join(os.environ["APPDATA"], "Blender Foundation", "Blender", "4.2", "scripts", "addons", "blender_mcp.py")
spec = importlib.util.spec_from_file_location("blender_mcp", path)
addon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(addon)
addon.register()
server = addon.BlenderMCPServer(host="127.0.0.1", port=9876)
bpy.types.blendermcp_server = server
server.start()
print("QUALITY_MCP_READY", flush=True)
