import argparse
import os
import json
import math
import numpy as np
import open3d as o3d


def split_ply_by_voxel(
    ply_path: str,
    out_dir: str,
    voxel_size: float,
    min_points_per_block: int,
    prefix: str = "block",
):
    os.makedirs(out_dir, exist_ok=True)

    pcd = o3d.io.read_point_cloud(ply_path)
    pts = np.asarray(pcd.points, dtype=np.float32)
    
    if pts.size == 0:
        raise ValueError("Empty point cloud loaded from: " + ply_path)

    has_colors = pcd.has_colors()
    if has_colors:
        cols = np.asarray(pcd.colors)
        if cols.size > 0:
            if cols.max() <= 1.0:
                cols = (np.clip(cols, 0.0, 1.0) * 255.0).round().astype(np.uint8)
            else:
                cols = np.clip(cols, 0.0, 255.0).astype(np.uint8)
        else:
            cols = cols.astype(np.uint8)
    else:
        cols = None
    has_normals = pcd.has_normals()
    nrms = np.asarray(pcd.normals, dtype=np.float32) if has_normals else None

    voxel_idx = np.floor(pts / voxel_size).astype(np.int64)  

    blocks = {}
    for i, key_arr in enumerate(voxel_idx):
        key = (int(key_arr[0]), int(key_arr[1]), int(key_arr[2]))
        blocks.setdefault(key, []).append(i)
    manifest = {
        "source_ply": os.path.basename(ply_path),
        "voxel_size": voxel_size,
        "split_mode": "voxel_3d",
        "blocks": []
    }

    for (ix, iy, iz), indices in blocks.items():

        if len(indices) < min_points_per_block:
            continue
        
        block_pts = pts[indices]
        block_pcd = o3d.t.geometry.PointCloud()
        # Store points as float
        block_pcd.point["positions"] = o3d.core.Tensor(block_pts, dtype=o3d.core.Dtype.Float32)
        # Store colors as uchar
        if has_colors:
            block_cols = cols[indices]
            block_pcd.point["colors"] = o3d.core.Tensor(block_cols, dtype=o3d.core.Dtype.UInt8)
        # Store normals as float
        if has_normals:
            block_nrms = nrms[indices]
            block_pcd.point["normals"] = o3d.core.Tensor(block_nrms, dtype=o3d.core.Dtype.Float32)

        # Compute AABB
        mn = block_pts.min(axis=0).tolist()
        mx = block_pts.max(axis=0).tolist()

        fname = f"{prefix}_x{ix}_y{iy}_z{iz}.ply"
        print("Writing block:", fname, "Points:", len(indices))
        fpath = os.path.join(out_dir, fname)

        o3d.t.io.write_point_cloud(fpath, block_pcd, write_ascii=False, compressed=True)
        manifest["blocks"].append({
            "key": {"ix": ix, "iy": iy, "iz": iz},
            # "file": os.path.abspath(fpath),
            "file": fname,
            "points": int(len(indices)),
            "aabb": {"min": mn, "max": mx}
        })
    # Sort blocks by voxel indices
    manifest["blocks"].sort(key=lambda b: (b["key"]["ix"], b["key"]["iy"], b["key"]["iz"]))

    json_path = os.path.join(out_dir, f"{prefix}.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    return json_path

def main():
    # Example usage:
    # python split_ply_by_voxel.py input/Carola_PointCloud.ply --output-dir output --voxel-size 10.0 --min-points 10
    parser = argparse.ArgumentParser(description="Split a PLY file into voxel-based blocks.")
    parser.add_argument("ply_path", help="Path to the source PLY file.")
    parser.add_argument("--output-dir", default="output", help="Output directory for generated blocks.")
    parser.add_argument("--voxel-size", type=float, default=10.0, help="Voxel edge length.")
    parser.add_argument(
        "--min-points",
        type=int,
        default=10,
        help="Discard blocks with fewer points than this threshold.",
    )
    parser.add_argument(
        "--prefix",
        default=None,
        help="Optional block file prefix (defaults to input filename without extension).",
    )
    args = parser.parse_args()
    print("Input PLY:", args.ply_path)
    auto_prefix = os.path.splitext(os.path.basename(args.ply_path))[0]
    prefix = args.prefix or auto_prefix

    json_out = split_ply_by_voxel(
        ply_path=args.ply_path,
        out_dir=args.output_dir,
        voxel_size=args.voxel_size, 
        min_points_per_block=args.min_points, # Minimum points threshold, discard blocks below this
        prefix=prefix,
    )
    print("manifest:", json_out)


if __name__ == "__main__":
    main()