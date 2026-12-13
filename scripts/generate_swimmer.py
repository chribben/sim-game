"""Generate the compact, articulated swimmer used by the web experience.

Run from the repository root:

  /Applications/Blender.app/Contents/MacOS/Blender \
    --background --factory-startup --python scripts/generate_swimmer.py

The script deliberately uses only Blender primitives and Python so both the
editable .blend source and the runtime GLB can be rebuilt without external
assets or add-ons.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = REPOSITORY_ROOT / "assets" / "source" / "swimmer.blend"
EXPORT_PATH = REPOSITORY_ROOT / "public" / "models" / "swimmer.glb"
FPS = 24


def reset_scene() -> None:
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.actions):
        # Materials and actions are recreated below; orphaned blocks make
        # repeat exports surprisingly difficult to inspect.
        for block in list(collection):
            if block.users == 0:
                collection.remove(block)


def make_material(name: str, color: tuple[float, float, float, float], roughness: float, metallic: float = 0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = color
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = color
    principled.inputs["Roughness"].default_value = roughness
    principled.inputs["Metallic"].default_value = metallic
    return material


def create_armature():
    data = bpy.data.armatures.new("SwimmerRig")
    armature = bpy.data.objects.new("SwimmerRig", data)
    bpy.context.collection.objects.link(armature)
    armature.show_in_front = True
    armature.data.display_type = "STICK"

    bpy.context.view_layer.objects.active = armature
    armature.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    bones: dict[str, bpy.types.EditBone] = {}

    def add_bone(
        name: str,
        head: tuple[float, float, float],
        tail: tuple[float, float, float],
        parent: str | None = None,
    ):
        bone = data.edit_bones.new(name)
        bone.head = head
        bone.tail = tail
        if parent:
            bone.parent = bones[parent]
        bones[name] = bone

    add_bone("Root", (0.0, 0.0, -0.08), (0.0, 0.0, 0.04))
    add_bone("Hips", (0.0, 0.0, -0.02), (0.0, 0.0, 0.15), "Root")
    add_bone("Spine", (0.0, 0.0, 0.12), (0.0, 0.0, 0.38), "Hips")
    add_bone("Chest", (0.0, 0.0, 0.36), (0.0, 0.0, 0.57), "Spine")
    add_bone("Neck", (0.0, 0.0, 0.56), (0.0, 0.0, 0.64), "Chest")
    add_bone("Head", (0.0, 0.0, 0.63), (0.0, 0.0, 0.88), "Neck")

    for suffix, side in (("L", -1.0), ("R", 1.0)):
        add_bone(
            f"UpperArm.{suffix}",
            (0.39 * side, 0.0, 0.49),
            (0.44 * side, 0.0, 0.16),
            "Chest",
        )
        add_bone(
            f"Forearm.{suffix}",
            (0.44 * side, 0.0, 0.16),
            (0.43 * side, 0.0, -0.15),
            f"UpperArm.{suffix}",
        )
        add_bone(
            f"Hand.{suffix}",
            (0.43 * side, 0.0, -0.15),
            (0.43 * side, 0.015, -0.30),
            f"Forearm.{suffix}",
        )
        add_bone(
            f"Thigh.{suffix}",
            (0.17 * side, 0.0, 0.0),
            (0.18 * side, 0.0, -0.38),
            "Hips",
        )
        add_bone(
            f"Shin.{suffix}",
            (0.18 * side, 0.0, -0.38),
            (0.17 * side, 0.0, -0.72),
            f"Thigh.{suffix}",
        )
        add_bone(
            f"Foot.{suffix}",
            (0.17 * side, 0.0, -0.72),
            (0.17 * side, 0.045, -0.94),
            f"Shin.{suffix}",
        )

    bpy.ops.object.mode_set(mode="POSE")
    for pose_bone in armature.pose.bones:
        pose_bone.rotation_mode = "QUATERNION"
    bpy.ops.object.mode_set(mode="OBJECT")
    return armature


def bind_object(obj, armature, bone_name: str) -> None:
    group = obj.vertex_groups.new(name=bone_name)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    modifier = obj.modifiers.new(name="SwimmerRig", type="ARMATURE")
    modifier.object = armature
    obj.parent = armature
    obj.matrix_parent_inverse = armature.matrix_world.inverted()


def smooth_mesh(obj) -> None:
    for polygon in obj.data.polygons:
        polygon.use_smooth = True


def ellipsoid(
    name: str,
    center: tuple[float, float, float],
    scale: tuple[float, float, float],
    material,
    armature,
    bone_name: str,
    segments: int = 20,
    rings: int = 12,
):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=rings,
        location=center,
    )
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    smooth_mesh(obj)
    bind_object(obj, armature, bone_name)
    return obj


def limb(
    name: str,
    start: tuple[float, float, float],
    end: tuple[float, float, float],
    radius: float,
    material,
    armature,
    bone_name: str,
    depth_scale: float = 0.92,
):
    start_vector = Vector(start)
    end_vector = Vector(end)
    direction = end_vector - start_vector
    obj = ellipsoid(
        name,
        tuple((start_vector + end_vector) * 0.5),
        (radius, radius * depth_scale, direction.length * 0.54),
        material,
        armature,
        bone_name,
    )
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0.0, 0.0, 1.0)).rotation_difference(direction.normalized())
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return obj


def torso_mesh(armature, material):
    rings = (
        (-0.06, 0.25, 0.155),
        (0.04, 0.29, 0.17),
        (0.18, 0.30, 0.175),
        (0.35, 0.36, 0.205),
        (0.49, 0.42, 0.215),
        (0.56, 0.31, 0.165),
    )
    sides = 20
    vertices: list[tuple[float, float, float]] = []
    faces: list[tuple[int, ...]] = []
    for z, width, depth in rings:
        for index in range(sides):
            angle = 2.0 * math.pi * index / sides
            # The upper back is slightly fuller than the abdomen. That small
            # asymmetry remains visible from the chase camera.
            y = math.sin(angle) * depth
            if y < 0.0 and z > 0.28:
                y *= 1.08
            vertices.append((math.cos(angle) * width, y, z))
    vertices.extend(((0.0, 0.0, rings[0][0]), (0.0, 0.0, rings[-1][0])))
    bottom_center = len(vertices) - 2
    top_center = len(vertices) - 1
    for ring_index in range(len(rings) - 1):
        current = ring_index * sides
        following = (ring_index + 1) * sides
        for index in range(sides):
            next_index = (index + 1) % sides
            faces.append((current + index, current + next_index, following + next_index, following + index))
    for index in range(sides):
        next_index = (index + 1) % sides
        faces.append((bottom_center, next_index, index))
        top_start = (len(rings) - 1) * sides
        faces.append((top_center, top_start + index, top_start + next_index))

    mesh = bpy.data.meshes.new("TorsoMesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Anatomical torso", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    smooth_mesh(obj)

    modifier = obj.modifiers.new(name="SwimmerRig", type="ARMATURE")
    modifier.object = armature
    obj.parent = armature
    obj.matrix_parent_inverse = armature.matrix_world.inverted()
    hips = obj.vertex_groups.new(name="Hips")
    spine = obj.vertex_groups.new(name="Spine")
    chest = obj.vertex_groups.new(name="Chest")
    for vertex in obj.data.vertices:
        z = vertex.co.z
        if z <= 0.09:
            hips.add([vertex.index], 1.0, "REPLACE")
        elif z < 0.28:
            blend = (z - 0.09) / 0.19
            hips.add([vertex.index], 1.0 - blend, "REPLACE")
            spine.add([vertex.index], blend, "REPLACE")
        elif z < 0.43:
            blend = (z - 0.28) / 0.15
            spine.add([vertex.index], 1.0 - blend, "REPLACE")
            chest.add([vertex.index], blend, "REPLACE")
        else:
            chest.add([vertex.index], 1.0, "REPLACE")
    return obj


def build_character(armature) -> None:
    wetsuit = make_material("Wetsuit navy", (0.012, 0.055, 0.075, 1.0), 0.36, 0.04)
    wetsuit_panel = make_material("Wetsuit slate", (0.035, 0.12, 0.15, 1.0), 0.42)
    accent = make_material("Signal coral", (0.88, 0.19, 0.08, 1.0), 0.38)
    skin = make_material("Skin", (0.57, 0.24, 0.14, 1.0), 0.58)
    cap = make_material("Swim cap", (1.0, 0.205, 0.025, 1.0), 0.28)
    goggles = make_material("Goggles", (0.005, 0.025, 0.035, 1.0), 0.2, 0.14)

    torso_mesh(armature, wetsuit)
    ellipsoid("Pelvis", (0.0, 0.0, -0.015), (0.29, 0.18, 0.19), wetsuit, armature, "Hips")
    ellipsoid("Back panel", (0.0, -0.194, 0.31), (0.205, 0.026, 0.255), wetsuit_panel, armature, "Spine", 18, 10)
    ellipsoid("Safety stripe", (0.0, -0.226, 0.39), (0.176, 0.018, 0.027), accent, armature, "Chest", 18, 8)

    for side in (-1, 1):
        ellipsoid("Piping", (side * .19, -.19, .32), (.014, .022, .195), accent, armature, "Spine")
    ellipsoid("Neck", (0.0, 0.0, 0.605), (0.105, 0.105, 0.10), skin, armature, "Neck", 18, 10)
    ellipsoid("Head", (0.0, 0.025, 0.75), (0.155, 0.16, 0.19), skin, armature, "Head")
    ellipsoid("Cap", (0.0, -0.026, 0.777), (0.164, 0.147, 0.174), cap, armature, "Head")
    ellipsoid("Face", (0.0, 0.108, 0.735), (0.132, 0.078, 0.145), skin, armature, "Head", 18, 10)
    ellipsoid("Nose", (0.0, 0.188, 0.744), (0.035, 0.047, 0.048), skin, armature, "Head", 14, 8)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.145,
        minor_radius=0.012,
        major_segments=20,
        minor_segments=6,
        location=(0.0, 0.01, 0.79),
    )
    strap = bpy.context.object
    strap.name = "Goggle strap"
    strap.data.materials.append(goggles)
    smooth_mesh(strap)
    bind_object(strap, armature, "Head")
    for side in (-1.0, 1.0):
        ellipsoid(
            f"Goggle lens {'L' if side < 0 else 'R'}",
            (0.065 * side, 0.17, 0.79),
            (0.057, 0.022, 0.038),
            goggles,
            armature,
            "Head",
            14,
            8,
        )

    for suffix, side in (("L", -1.0), ("R", 1.0)):
        shoulder = (0.39 * side, 0.0, 0.49)
        elbow = (0.44 * side, 0.0, 0.16)
        wrist = (0.43 * side, 0.0, -0.15)
        hand_end = (0.43 * side, 0.015, -0.30)
        ellipsoid(f"Shoulder.{suffix}", shoulder, (0.125, 0.12, 0.13), wetsuit, armature, f"UpperArm.{suffix}")
        limb(f"Upper arm.{suffix}", shoulder, elbow, 0.108, wetsuit, armature, f"UpperArm.{suffix}")
        ellipsoid(f"Elbow.{suffix}", elbow, (0.092, 0.086, 0.096), wetsuit, armature, f"Forearm.{suffix}")
        limb(f"Forearm.{suffix}", elbow, wrist, 0.087, wetsuit, armature, f"Forearm.{suffix}")
        ellipsoid(
            f"Wrist.{suffix}",
            wrist,
            (0.078, 0.062, 0.09),
            skin,
            armature,
            f"Forearm.{suffix}",
            14,
            8,
        )
        # Hands remain rigidly attached to the forearm. Keeping the wrist bone
        # available in the source rig is useful for future animation, but a
        # separate rigidly weighted hand can expose a gap at this screen scale.
        limb(f"Hand.{suffix}", wrist, hand_end, 0.073, skin, armature, f"Forearm.{suffix}", 0.58)

        hip = (0.17 * side, 0.0, 0.0)
        knee = (0.18 * side, 0.0, -0.38)
        ankle = (0.17 * side, 0.0, -0.72)
        toe = (0.17 * side, 0.045, -0.94)
        limb(f"Thigh.{suffix}", hip, knee, 0.145, wetsuit, armature, f"Thigh.{suffix}")
        ellipsoid(f"Knee.{suffix}", knee, (0.12, 0.112, 0.13), wetsuit, armature, f"Shin.{suffix}")
        limb(f"Shin.{suffix}", knee, ankle, 0.105, wetsuit, armature, f"Shin.{suffix}")
        ellipsoid(
            f"Ankle.{suffix}",
            ankle,
            (0.083, 0.072, 0.095),
            skin,
            armature,
            f"Shin.{suffix}",
            14,
            8,
        )
        # A tapered-looking, plantar-flexed bare foot. Its long axis follows
        # the body rather than becoming a vertical flipper after export.
        limb(f"Foot.{suffix}", ankle, toe, 0.072, skin, armature, f"Shin.{suffix}", 0.48)


def clear_pose(armature) -> None:
    for bone in armature.pose.bones:
        bone.matrix_basis.identity()
    bpy.context.view_layer.update()


def direction_matrix(head: Vector, direction: Vector) -> Matrix:
    y_axis = direction.normalized()
    reference = Vector((1.0, 0.0, 0.0))
    if abs(y_axis.dot(reference)) > 0.94:
        reference = Vector((0.0, 1.0, 0.0))
    x_axis = (reference - y_axis * y_axis.dot(reference)).normalized()
    z_axis = x_axis.cross(y_axis).normalized()
    x_axis = y_axis.cross(z_axis).normalized()
    return Matrix(
        (
            (x_axis.x, y_axis.x, z_axis.x, head.x),
            (x_axis.y, y_axis.y, z_axis.y, head.y),
            (x_axis.z, y_axis.z, z_axis.z, head.z),
            (0.0, 0.0, 0.0, 1.0),
        )
    )


def point_bone(armature, bone_name: str, direction: tuple[float, float, float]) -> None:
    pose_bone = armature.pose.bones[bone_name]
    pose_bone.matrix = direction_matrix(pose_bone.head.copy(), Vector(direction))
    bpy.context.view_layer.update()


def key_pose(armature, frame: int) -> None:
    for bone in armature.pose.bones:
        bone.keyframe_insert("rotation_quaternion", frame=frame, group=bone.name)


# Upper arm and forearm directions in swimmer space (out, down, forward).
# In the pull the forearm drops beneath the elbow. On the way forward
# the elbow breaks the surface first and the hand trails close to the water.
CRAWL_ARM_POSES = (
    ((0.00, 0.01, 1.00), (0.00, 0.12, 0.99)),  # reach
    ((0.06, 0.01, 1.00), (0.04, 0.22, 0.98)),
    ((0.18, 0.09, 0.98), (-0.08, 0.57, 0.82)),  # catch
    ((0.36, 0.33, 0.87), (-0.31, 0.94, 0.12)),
    ((0.52, 0.75, 0.42), (-0.54, 0.72, -0.44)),
    ((0.47, 0.84, -0.28), (-0.53, 0.37, -0.76)),
    ((0.27, 0.54, -0.79), (-0.27, 0.14, -0.95)),  # push
    ((0.11, 0.14, -0.98), (-0.04, 0.08, -1.00)),
    ((0.16, -0.38, -0.91), (0.10, 0.47, -0.88)),  # exit
    ((0.43, -0.71, -0.56), (0.13, 0.87, -0.47)),
    ((0.72, -0.69, -0.01), (-0.04, 0.98, 0.16)),  # high elbow
    ((0.66, -0.47, 0.58), (-0.20, 0.74, 0.64)),
    ((0.45, -0.20, 0.87), (-0.22, 0.53, 0.82)),
    ((0.20, 0.02, 0.98), (-0.13, 0.37, 0.92)),  # hand entry
    ((0.07, 0.13, 0.99), (-0.06, 0.29, 0.96)),
    ((0.01, 0.08, 1.00), (-0.01, 0.18, 0.98)),
)


def arm_pose_at(phase: float, side: float):
    # Interpolate directions around the loop before solving the bone rotations.
    # This keeps the wrist path smooth even as the arm passes vertical.
    n = len(CRAWL_ARM_POSES)
    index = math.floor(phase * n)
    t = phase * n - index

    def segment(j):
        a, b, c, d = (Vector(CRAWL_ARM_POSES[(index + k) % n][j]) for k in (-1, 0, 1, 2))
        v = b + 0.5 * t * ((c - a) + t * ((2*a - 5*b + 4*c - d) + t * (3*(b-c) + d-a)))
        return (side * v.x, v.y, v.z)

    return segment(0), segment(1)


def create_crawl_action(armature):
    action = bpy.data.actions.new("Crawl")
    armature.animation_data_create()
    armature.animation_data.action = action
    previous = {}
    frames = 2 * FPS
    for index in range(frames + 1):
        phase = index / frames
        clear_pose(armature)
        # Raise the recovering shoulder, lengthening the opposite reach.
        roll = -math.sin((phase + .055) * math.tau) * math.radians(18)
        armature.pose.bones["Spine"].rotation_quaternion = Matrix.Rotation(roll, 4, "Y").to_quaternion()
        armature.pose.bones["Chest"].rotation_quaternion = Matrix.Rotation(roll * 0.45, 4, "Y").to_quaternion()
        bpy.context.view_layer.update()

        for suffix, side, offset in (("L", -1.0, 0), ("R", 1.0, .5)):
            upper, forearm = arm_pose_at(phase + offset, side)
            point_bone(armature, f"UpperArm.{suffix}", upper)
            point_bone(armature, f"Forearm.{suffix}", forearm)
            point_bone(armature, f"Hand.{suffix}", forearm)

            kick_phase = (phase + offset) * math.tau
            thigh_y = 0.15 * math.sin(kick_phase)
            shin_y = 0.19 * math.sin(kick_phase - 0.72)
            knee_bend = max(0.0, math.sin(kick_phase - 0.35))
            point_bone(armature, f"Thigh.{suffix}", (0.018 * side, thigh_y, -0.99))
            point_bone(
                armature,
                f"Shin.{suffix}",
                (-0.01 * side, shin_y + knee_bend * 0.10, -0.98 + knee_bend * 0.08),
            )
            point_bone(armature, f"Foot.{suffix}", (0.0, -0.06 + shin_y, -0.99))

        breath = math.radians(35) * max(0.0, math.sin((phase - .445) * math.tau)) ** 2
        armature.pose.bones["Head"].rotation_quaternion = Matrix.Rotation(breath, 4, "Y").to_quaternion()
        # Equivalent quaternion signs can cause a full spin when Blender
        # interpolates each component between keyframes. Stay on one branch.
        for bone in armature.pose.bones:
            rotation = bone.rotation_quaternion
            if bone.name in previous and rotation.dot(previous[bone.name]) < 0:
                rotation.negate()
            previous[bone.name] = rotation.copy()
        key_pose(armature, index)

    action.frame_start = 0
    action.frame_end = frames
    action.use_cyclic = True
    return action


def create_dive_action(armature):
    action = bpy.data.actions.new("Dive")
    armature.animation_data.action = action
    for i in range(17):
        clear_pose(armature)
        phase = i * math.tau / 16
        # A dolphin kick travels down the body with increasing amplitude.
        for name, amplitude, lag in (("Hips", 7, 0), ("Spine", -5, .4), ("Chest", -4, .7)):
            angle = math.radians(amplitude) * math.sin(phase - lag)
            armature.pose.bones[name].rotation_quaternion = Matrix.Rotation(angle, 4, "X").to_quaternion()
        armature.pose.bones["Neck"].rotation_quaternion = Matrix.Rotation(.19, 4, "X").to_quaternion()
        bpy.context.view_layer.update()
        for suffix, side in (("L", -1.0), ("R", 1.0)):
            point_bone(armature, f"UpperArm.{suffix}", (-.48 * side, -.05, .88))
            point_bone(armature, f"Forearm.{suffix}", (-.42 * side, -.03, .91))
            point_bone(armature, f"Thigh.{suffix}", (-.1 * side, .27 * math.sin(phase - .65), -1))
            point_bone(armature, f"Shin.{suffix}", (-.08 * side, .47 * math.sin(phase - 1.55) - .22, -1))
        key_pose(armature, 1 + i * 2)
    action.frame_start = 1
    action.frame_end = 33
    action.use_cyclic = True
    return action


def create_float_action(armature):
    action = bpy.data.actions.new("Float")
    armature.animation_data_create()
    armature.animation_data.action = action
    frames = (1, 25, 49, 73, 97)
    for index, frame in enumerate(frames):
        clear_pose(armature)
        phase = index / 4.0 * math.tau
        armature.pose.bones["Spine"].rotation_quaternion = Matrix.Rotation(math.sin(phase) * 0.025, 4, "X").to_quaternion()
        bpy.context.view_layer.update()
        for suffix, side in (("L", -1.0), ("R", 1.0)):
            scull = math.sin(phase + (0.0 if side < 0 else math.pi))
            point_bone(armature, f"UpperArm.{suffix}", (0.34 * side, -0.08, -0.94))
            point_bone(armature, f"Forearm.{suffix}", (0.46 * side, 0.16 + scull * 0.10, -0.87))
            point_bone(armature, f"Hand.{suffix}", (0.34 * side, 0.2 + scull * 0.12, -0.91))
            leg_phase = phase + (0.0 if side < 0 else math.pi)
            point_bone(armature, f"Thigh.{suffix}", (0.01 * side, math.sin(leg_phase) * 0.035, -1.0))
            point_bone(armature, f"Shin.{suffix}", (0.0, math.sin(leg_phase - 0.4) * 0.055, -1.0))
            point_bone(armature, f"Foot.{suffix}", (0.0, -0.05, -1.0))
        key_pose(armature, frame)
    action.frame_start = 1
    action.frame_end = 97
    action.use_cyclic = True
    return action


def configure_animation_export(armature, actions) -> None:
    armature.animation_data_create()
    armature.animation_data.action = None
    for action in actions:
        track = armature.animation_data.nla_tracks.new()
        track.name = action.name
        track.strips.new(action.name, int(action.frame_start), action)
        track.mute = True


def main() -> None:
    SOURCE_PATH.parent.mkdir(parents=True, exist_ok=True)
    EXPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    reset_scene()
    bpy.context.scene.render.fps = FPS
    armature = create_armature()
    build_character(armature)
    crawl = create_crawl_action(armature)
    float_action = create_float_action(armature)
    dive = create_dive_action(armature)
    configure_animation_export(armature, (crawl, float_action, dive))
    clear_pose(armature)

    bpy.context.scene["asset_description"] = "Procedural 1.86m open-water swimmer with crawl, dive and float cycles"
    bpy.context.scene["generator"] = "scripts/generate_swimmer.py"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(EXPORT_PATH),
        export_format="GLB",
        use_selection=False,
        export_animations=True,
        export_skins=True,
        export_yup=True,
    )
    print(f"Generated {EXPORT_PATH.relative_to(REPOSITORY_ROOT)}")


if __name__ == "__main__":
    main()
