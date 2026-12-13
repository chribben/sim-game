"""Rebuild Swell's game meshes with Blender 5.2. See assets/WILDLIFE.md.

blender --background --factory-startup --python-exit-code 1 \
    --python scripts/rig_wildlife.py -- /path/to/cc0/glbs
"""

from hashlib import sha256
from pathlib import Path
import sys
import bpy
from mathutils import Vector

SOURCE = Path(sys.argv[sys.argv.index("--") + 1])
DEST = Path(__file__).resolve().parents[1] / "public" / "models"
SOURCES = {
    "humpback-whale": "15371e6bf962790eb06713664655f40f49f628273e8f7a3aa93671193fa3b193",
    "bottlenose-dolphin": "db67c806caea1d4a31218e8d8c7ffdebf8e37b8196e18b04f3683b743452f190",
    "green-sea-turtle": "ef33219e3e3d5732026de7f2a237551cdef7a13b37ff970fce64e7f056bec348",
    "mahi-mahi-fish": "2adb8e3cd0759cbb43458fae72e1b9ff767ae9c92ef065c8bd94f2dd995db6a6",
    "sardine-fish": "d63e4742e6a4e94064bc8702b6eb53d51a0a31ef6225c4b637edaa5fb3e4c4a8",
    "yellowfin-tuna": "2d11460ae5b43141746ee3c5a1b8f1c7278a12d71cc862f7d6166edbe06e49c1",
}


def smooth(a, b, x):
    u = min(1., max(0., (x-a)/(b-a)))
    return u*u*(3-2*u)


def neutral_pose(mesh, species):
    # The source animals are posed mid-stroke. Unbend them into a neutral
    # position before binding the bones, using the midline of the torso.
    length = mesh.dimensions.y
    for v in mesh.data.vertices:
        y, forward, z = v.co / length
        x = -forward
        if species == "humpback-whale":
            z -= .04 + .28*x + .37*max(0., x-.15) + .56*min(0., x+.31)
            z *= .82
            y *= .94
        elif species == "bottlenose-dolphin":
            z -= .059 + .09*x - 1.24*min(0., x-.04)**2 - .135*max(0., x-.25)
            z *= .81
        elif species == "mahi-mahi-fish":
            # Keep the high dorsal fin and blunt forehead, but slim down the
            # very deep, broad body of the original sculpt.
            z *= .5
            y *= .51
        v.co = x, y, z
    # Clear normals inherited from the posed mesh.
    if mesh.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for poly in mesh.data.polygons:
        poly.use_smooth = True


def rig(mesh, species):
    turtle = species == "green-sea-turtle"
    whale = species == "humpback-whale"
    shoulder = .26 if turtle else .15
    span = .22 if turtle else .115 if whale else .085
    stations = [.0, -.125, -.24, -.33, -.405]
    bpy.ops.object.armature_add(enter_editmode=True)
    armature = bpy.context.object
    armature.name = "WildlifeRig"
    bones = armature.data.edit_bones
    bones.remove(bones[0])

    def bone(name, start, end, parent=None):
        b = bones.new(name)
        b.head, b.tail = start, end
        b.align_roll(Vector((0, 0, 1)))
        if parent:
            b.parent = bones[parent]
        mesh.vertex_groups.new(name=name)

    bone("Body", (.35, 0, 0), (0, 0, 0))
    if turtle:
        bone("Neck", (.27, 0, 0), (.48, 0, 0), "Body")
    else:
        for i, x in enumerate(stations):
            tail = stations[i+1] if i+1 < len(stations) else -.5
            bone(f"Spine{i}", (x, 0, 0), (tail, 0, 0), f"Spine{i-1}" if i else "Body")
    for s, suffix in [(-1, "Left"), (1, "Right")]:
        bone(suffix, (shoulder, s*span, -.045),
             (shoulder, s*span*1.68, -.045), "Body")
        bone(suffix+"Tip", (shoulder, s*span*1.68, -.045),
             (shoulder, s*span*2.35, -.045), suffix)
        if turtle:
            bone(suffix+"Rear", (-.29, .13*s, -.07), (-.46, .13*s, -.07), "Body")
    bpy.ops.object.mode_set(mode="OBJECT")

    for v in mesh.data.vertices:
        x, y, z = v.co
        suffix = "Left" if y < 0 else "Right"
        reach = abs(y)
        weights = {}
        if turtle:
            fore = smooth(.19, .29, reach)*smooth(.105, .21, x)
            rear = smooth(.33, .408, -x)*smooth(.035, .12, reach)
            neck = smooth(.26, .37, x)*(1-smooth(.065, .135, reach))
            weights[suffix+"Rear"] = rear
            weights["Neck"] = neck
            weights["Body"] = 1-fore-rear-neck
        else:
            fore = smooth(span, span+.045, reach)*smooth(-.06,.045,x)
            if whale:
                fore *= 1-smooth(-.145, -.055, z)
            else:
                fore *= 1-smooth(-.085, -.038, z)
            rest = 1-fore
            parent = "Body"
            for i, pivot in enumerate(stations):
                radius = .072 if i<3 else .042
                amount = rest*smooth(-radius, radius, pivot-x)
                weights[parent] = rest-amount
                rest, parent = amount, f"Spine{i}"
            weights[parent] = rest
        tip = smooth(span*1.36, span*2, reach)
        weights[suffix] = fore*(1-tip)
        weights[suffix+"Tip"] = fore*tip
        for name, weight in weights.items():
            if weight > .00001:
                mesh.vertex_groups[name].add([v.index], weight, "REPLACE")

    mesh.modifiers.new("Skin", "ARMATURE").object = armature
    mesh.parent = armature


def fish_lods(mesh):
    # Share one material and one set of UVs between the two instanced batches.
    for name, ratio in (("Far", .043), ("Near", .21)):
        obj = mesh
        if name == "Far":
            obj = mesh.copy()
            obj.data = mesh.data.copy()
            bpy.context.collection.objects.link(obj)
        obj.name = name
        bpy.context.view_layer.objects.active = obj
        m = obj.modifiers.new("Reduce", "DECIMATE")
        m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)
    for image in bpy.data.images:
        if image.size[0] > 768:
            image.scale(768, 768)
            image.pack()


for species, digest in SOURCES.items():
    source = SOURCE / (species + ".glb")
    if sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError(f"{species} source has changed. Check its pose and licence first.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    mesh = next(obj for obj in bpy.context.scene.objects if obj.type == 'MESH')
    bpy.context.view_layer.objects.active = mesh
    neutral_pose(mesh, species)
    fish = species.endswith(("fish", "tuna"))
    if fish:
        fish_lods(mesh)
    else:
        rig(mesh, species)
    bpy.ops.export_scene.gltf(filepath=str(DEST / source.name), export_format='GLB',
                              export_image_format='JPEG' if fish else 'AUTO',
                              export_image_quality=92,
                              export_animations=False, export_skins=True, export_yup=True)
